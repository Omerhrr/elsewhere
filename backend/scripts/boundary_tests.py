#!/usr/bin/env python3
"""Elsewhere money-boundary test suite (§74, §88).

Runs against the LIVE API on :8000 with a fresh demo-funded user and
audits every money boundary the Master Plan calls out:

  B01  integer minor units only (0 / negative / fractional rejected)
  B02  first-class currency guards (GBP coming-soon refuses)
  B03  authorization holds are not spendable (available vs held)
  B04  insufficient funds refused with honest message
  B05  idempotent replay collapses to ONE debit (§66)
  B06  idempotency key reuse with different payload → 422
  B07  quote consumed exactly once (§11)
  B08  expired quote never executes (§11)
  B09  deposit fee math exact (1.5% card funding)
  B10  withdrawal above available refused
  B11  LP withdrawal above position refused (§56)
  B12  concurrent sends never double-spend (race)
  B13  refund issued at most once per transaction (§29)
  B14  dispute lifecycle → provisional refund (§30) + duplicate blocked
  B15  dispute lifecycle → rejected path keeps the charge
  B16  dispute messages + withdrawal
  B17  FULL money audit: per-currency movements == balance deltas (§88)
  B18  every observed status is an honest state (§2.4)
  B19  ops reconciliation: conservation + projection invariants
"""
from __future__ import annotations

import json
import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

BASE = "http://localhost:8000/api"

# ---------------------------------------------------------------- harness

RESULTS: list[tuple[str, bool, str]] = []


def check(name: str, cond: bool, extra: str = "") -> None:
    RESULTS.append((name, bool(cond), extra))
    print(f"{'PASS' if cond else 'FAIL'}  {name}  {extra}")


def register() -> str:
    req = urllib.request.Request(BASE + "/auth/register", method="POST")
    req.add_header("Content-Type", "application/json")
    body = json.dumps({
        "email": f"boundary_{int(time.time() * 1000)}@elsewhere.app", "password": "secret123",
        "first_name": "Boundary", "last_name": "Audit", "with_demo_funds": True,
    }).encode()
    with urllib.request.urlopen(req, body) as r:
        return json.loads(r.read())["access_token"]


TOKEN = register()


def call(method: str, path: str, body: dict | None = None, headers: dict | None = None):
    req = urllib.request.Request(BASE + path, method=method)
    req.add_header("Authorization", f"Bearer {TOKEN}")
    req.add_header("Content-Type", "application/json")
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    data = json.dumps(body).encode() if body is not None else None
    try:
        with urllib.request.urlopen(req, data) as r:
            return json.loads(r.read()), r.status
    except urllib.error.HTTPError as e:
        try:
            return json.loads(e.read()), e.code
        except Exception:  # noqa: BLE001
            return {}, e.code


def txns() -> list[dict]:
    data, _ = call("GET", "/transactions")
    return data["transactions"]


def accounts() -> dict[str, dict]:
    data, _ = call("GET", "/accounts")
    return {a["currency"]: a for a in data["accounts"]}


def wait_terminal(ids: list[str], timeout: float = 45.0) -> dict[str, dict]:
    """Poll until every txn leaves processing/pending/unknown/held."""
    deadline = time.time() + timeout
    out: dict[str, dict] = {}
    pending = set(ids)
    while pending and time.time() < deadline:
        for tid in list(pending):
            t, _ = call("GET", f"/transactions/{tid}")
            out[tid] = t
            if t.get("status") in ("completed", "failed"):
                pending.discard(tid)
        if pending:
            time.sleep(1.5)
    return out


# ---------------------------------------------------------------- B01 engine units
print("— integer minor-unit engine (§74) —")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.money import convert_minor, transfer_fee  # noqa: E402

try:
    convert_minor(10_000, 1546.2, "USD", "NGN", _force_float="x")  # type: ignore
    check("B01a convert_minor signature strict", False, "unexpected kwarg accepted")
except TypeError:
    check("B01a convert_minor signature strict", True)
except Exception:  # noqa: BLE001
    check("B01a convert_minor signature strict", True)

ok = convert_minor(25_000, 1546.2, "USD", "NGN") == int(round(25_000 * 1546.2 * (10 ** 0)))
ok2 = convert_minor(3_865_500, 0.000647, "NGN", "USD") == int(round(3_865_500 * 0.000647 * (10 ** 0)))
check("B01b cross-precision math exact", ok and ok2, f"USD→NGN={ok} NGN→USD={ok2}")
check("B01c fee floors honored", transfer_fee(1_000, "USD") == 50 and transfer_fee(100_000, "USD") == 400)

# ---------------------------------------------------------------- setup
accts0 = accounts()
INIT = {c: a["available"] for c, a in accts0.items()}
print(f"— fresh user balances: {INIT} —")

data, _ = call("GET", "/recipients")
amara = next(r for r in data["recipients"] if r["currency"] == "NGN")

# ---------------------------------------------------------------- B01 API rejection
_, c0 = call("POST", "/sends/plan", {"recipient_id": amara["id"], "src": "USD", "dst": "NGN", "amount": 0})
_, cn = call("POST", "/sends/plan", {"recipient_id": amara["id"], "src": "USD", "dst": "NGN", "amount": -50_000})
_, cf = call("POST", "/sends/plan", {"recipient_id": amara["id"], "src": "USD", "dst": "NGN", "amount": 10.5})
check("B01d zero amount → 422", c0 == 422, f"got {c0}")
check("B01e negative amount → 422", cn == 422, f"got {cn}")
check("B01f fractional minor → 422", cf == 422, f"got {cf}")

# ---------------------------------------------------------------- B02 coming soon
_, cg1 = call("POST", "/converts/plan", {"src": "GBP", "dst": "USD", "amount": 10_000})
_, cg2 = call("POST", "/converts/plan", {"src": "USD", "dst": "GBP", "amount": 10_000})
check("B02 GBP refuses both directions", cg1 == 409 and cg2 == 409, f"{cg1}/{cg2}")

# ---------------------------------------------------------------- B03 hold discipline
card, _ = call("POST", "/cards/virtual")
hold, hs = call("POST", f"/cards/{card['id']}/hold-sim")
check("B03a hold accepted", hs == 200 and hold.get("status") == "held", hold.get("id", ""))
held_now = accounts()["USD"]
check("B03b hold moves 300.00 → held", held_now["held"] >= 30_000 and held_now["available"] == INIT["USD"] - 30_000,
      f"avail={held_now['available']:,}")
time.sleep(8)
t_hold, _ = call("GET", f"/transactions/{hold['id']}")
after_hold = accounts()["USD"]["available"]
check("B03c captured 260 released 40",
      t_hold.get("amount") == 26_000 and t_hold.get("status") == "completed"
      and after_hold == INIT["USD"] - 26_000,
      f"final={t_hold.get('amount') / 100:.2f} avail={after_hold:,}")

# ---------------------------------------------------------------- B04 insufficient
q_big, _ = call("POST", "/sends/plan", {"recipient_id": amara["id"], "src": "USD", "dst": "NGN", "amount": 600_000})
_, sb = call("POST", "/sends", {"quote_id": q_big["id"], "recipient_id": amara["id"]})
check("B04 over-balance send → 400", sb == 400)

# ---------------------------------------------------------------- B05 idempotent replay
IDE = "boundary-idem-001"
q1, _ = call("POST", "/sends/plan", {"recipient_id": amara["id"], "src": "USD", "dst": "NGN", "amount": 25_000})
s1, _ = call("POST", "/sends", {"quote_id": q1["id"], "recipient_id": amara["id"]}, {"Idempotency-Key": IDE})
s2, _ = call("POST", "/sends", {"quote_id": q1["id"], "recipient_id": amara["id"]}, {"Idempotency-Key": IDE})
bal_after_replay = accounts()["USD"]["available"]
check("B05a replay returns same txn", s1.get("id") == s2.get("id"), f"{s1.get('id')} vs {s2.get('id')}")
check("B05b debited exactly once",
      bal_after_replay == after_hold - (q1["source_amount"] + q1["fee"]),
      f"avail={bal_after_replay:,}")

# ---------------------------------------------------------------- B06 key conflict
q_other, _ = call("POST", "/sends/plan", {"recipient_id": amara["id"], "src": "USD", "dst": "NGN", "amount": 33_000})
body_conf, code_conf = call("POST", "/sends", {"quote_id": q_other["id"], "recipient_id": amara["id"]},
                            {"Idempotency-Key": IDE})
check("B06 same key different payload → 422", code_conf == 422, f"got {code_conf}")

# ---------------------------------------------------------------- B07/B08 quotes
qc, _ = call("POST", "/converts/plan", {"src": "USD", "dst": "EUR", "amount": 10_000})
cv1, _ = call("POST", "/converts", {"quote_id": qc["id"]})
cv2, _ = call("POST", "/converts", {"quote_id": qc["id"]})
check("B07 consumed quote → 409", cv1.get("id") != cv2.get("id") and cv2.get("id") is None
      and "already used" in str(cv2.get("detail", "")), str(cv2.get("detail", ""))[:40])

qe, _ = call("POST", "/converts/plan", {"src": "USD", "dst": "EUR", "amount": 10_000})
call("POST", f"/demo/age-quote?quote_id={qe['id']}&seconds=61")
cvx, code_x = call("POST", "/converts", {"quote_id": qe["id"]})
check("B08 expired quote → 410", code_x == 410, str((cvx or {}).get("detail", code_x))[:40])

# ---------------------------------------------------------------- B09 deposit fee
dep, _ = call("POST", "/deposits", {"currency": "USD", "amount": 10_000, "method": "card"})
check("B09a card deposit fee = 1.5%", dep.get("fee") == 150 and dep.get("amount") == 9_850,
      f"fee={dep.get('fee')} credit={dep.get('amount')}")
dep_deadline = time.time() + 10
t_dep: dict = {}
while time.time() < dep_deadline:
    t_dep, _ = call("GET", f"/transactions/{dep['id']}")
    if t_dep.get("status") == "completed":
        break
    time.sleep(1.5)
check("B09b deposit settles to available", t_dep.get("status") == "completed"
      and accounts()["USD"]["pending"] == 0)

# ---------------------------------------------------------------- B10 withdrawal
avail_now = accounts()["USD"]["available"]
wbig, code_w = call("POST", "/withdrawals", {"currency": "USD", "amount": avail_now + 10_000})
check("B10 over-balance withdrawal → 400", code_w == 400 and "Insufficient" in str(wbig.get("detail", "")),
      str(wbig.get("detail", code_w))[:40])

# ---------------------------------------------------------------- B11 LP boundaries
pools, _ = call("GET", "/lp/pools")
usd_pool = next(p for p in pools["pools"] if p["currency"] == "USD")
call("POST", "/lp/onboarding")
pos, _ = call("POST", "/lp/positions", {"pool_id": usd_pool["id"], "amount": 20_000})
wo1, code_o1 = call("POST", "/lp/withdrawals", {"position_id": pos["id"], "amount": 20_001})
check("B11a LP over-position → 400", code_o1 == 400 and "exceeds" in str(wo1.get("detail", "")),
      str(wo1.get("detail", code_o1))[:40])
wo3, code_o3 = call("POST", "/lp/withdrawals", {"position_id": pos["id"], "amount": pos["principal"] + 1})
check("B11b LP principal+1 → 400", code_o3 == 400
      and ("exceeds" in str(wo3.get("detail", "")) or "principal" in str(wo3.get("detail", ""))),
      str(wo3.get("detail", code_o3))[:40])
wok, code_ok = call("POST", "/lp/withdrawals", {"position_id": pos["id"], "amount": 5_000})
check("B11c LP normal withdrawal ok", code_ok == 200 and wok.get("status") in ("pending", "queued"),
      wok.get("status", code_ok))

# ---------------------------------------------------------------- B12 concurrency race
RACE_N, RACE_AMT = 10, 70_000  # 10 × $700 = $7,000 > available → forced contention
pre_race = accounts()["USD"]["available"]
race_results: list = []
race_lock = threading.Lock()
barrier = threading.Barrier(RACE_N)


def racer(i: int) -> None:
    barrier.wait()
    q, _ = call("POST", "/sends/plan", {"recipient_id": amara["id"], "src": "USD", "dst": "NGN", "amount": RACE_AMT})
    if "id" not in q:
        with race_lock:
            race_results.append({"err": q})
        return
    body, code = call("POST", "/sends", {"quote_id": q["id"], "recipient_id": amara["id"]},
                      {"Idempotency-Key": f"race-{i}-{int(time.time() * 1000)}-{q['id'][:8]}"})
    with race_lock:
        race_results.append({"code": code, "txn": body, "fee": q["fee"], "src": q["source_amount"]})


threads = [threading.Thread(target=racer, args=(i,)) for i in range(RACE_N)]
[t.start() for t in threads]
[t.join() for t in threads]
ok_sends = [r for r in race_results if r.get("code") == 200]
bad_sends = [r for r in race_results if r.get("code") != 200]
ids_race = [r["txn"]["id"] for r in ok_sends]
check("B12a race produced both outcomes", len(ok_sends) >= 1 and len(bad_sends) >= 1,
      f"{len(ok_sends)} ok / {len(bad_sends)} refused")
check("B12b every refusal is honest 400", all(r.get("code") == 400 for r in bad_sends),
      str(sorted({r.get('code') for r in bad_sends})))

# let every racing txn reach a terminal state, then audit balances.
# The B11 LP withdrawal (eta +6s) also settles inside this window — wait for
# it so its credit is included in the expected-balance arithmetic.
wait_terminal(ids_race, timeout=40)
deadline_lp = time.time() + 15
while time.time() < deadline_lp:
    lpts, _ = call("GET", "/lp/transactions")
    if any(lt["type"] == "withdraw_executed" for lt in lpts["transactions"]):
        break
    time.sleep(1.5)
mid_all_ids = [t["id"] for t in txns()]
all_txns = wait_terminal(mid_all_ids, timeout=40)  # settle everything incl. deposits
final_mid = accounts()["USD"]["available"]
expected = pre_race + wok["amount"] - sum(
    (r["src"] + r["fee"]) for r in ok_sends
    if all_txns[r["txn"]["id"]]["status"] != "failed"
)
check("B12c no double-spend (exact)", final_mid == expected, f"{final_mid:,} vs {expected:,}")
check("B12d balance never negative", final_mid >= 0, f"{final_mid:,}")

# ---------------------------------------------------------------- B13/B14/B15/B16 disputes on merchant txns
links, _ = call("GET", "/merchant/links")
mids = []
for _ in range(4):
    m, _ = call("POST", "/merchant/link/pay", {"link_index": 0, "funding_currency": "NGN"})  # ₦5,000 each
    mids.append(m["id"])
m_all = wait_terminal(mids, timeout=20)
m_ok = [t for t in m_all.values() if t["status"] == "completed"]
check("B13a four completed merchant txns", len(m_ok) == 4, f"{len(m_ok)}/4 completed")

refund1, _ = call("POST", f"/transactions/{mids[0]}/refund-sim")
check("B13b refund is new linked event", refund1.get("type") == "refund" and refund1.get("linked_txn_id") == mids[0])
_, refund2c = call("POST", f"/transactions/{mids[0]}/refund-sim")
check("B13c double refund → 409", refund2c == 409, f"got {refund2c}")

d1, _ = call("POST", "/disputes", {"txn_id": mids[1], "category": "duplicate_charge",
                                   "description": "Charged twice on the same receipt."})
check("B14a dispute opened", d1.get("status") == "open", d1.get("id", ""))
_, dup = call("POST", "/disputes", {"txn_id": mids[1], "category": "fraudulent", "description": "again"})
check("B14b duplicate active dispute → 409", dup == 409, f"got {dup}")
check("B14c dispute refundable category listed", len(d1.get("updates", [])) >= 2)

deadline = time.time() + 40
d1_final = d1
while time.time() < deadline:
    d1_final, _ = call("GET", f"/disputes/{d1['id']}")
    if str(d1_final.get("status", "")).startswith("resolved"):
        break
    time.sleep(2)
check("B14d dispute resolved in favor", d1_final.get("status") == "resolved_refund", d1_final.get("status", ""))
ngn_now = accounts()["NGN"]["available"]
found_refund = next((t for t in txns()
                     if t["type"] == "refund" and t.get("linked_txn_id") == mids[1]), None)
check("B14e provisional credit posted", found_refund is not None and ngn_now > 0,
      found_refund["reference"] if found_refund else "missing")
orig_after, _ = call("GET", f"/transactions/{mids[1]}")

check("B14f original txn immutable", orig_after["status"] == "completed" and orig_after["amount"] == m_all[mids[1]]["amount"],
      "§29: refund is a separate event")

d2, _ = call("POST", "/disputes", {"txn_id": mids[2], "category": "not_received", "description": "Never arrived."})
deadline = time.time() + 40
d2_final = d2
while time.time() < deadline:
    d2_final, _ = call("GET", f"/disputes/{d2['id']}")
    if str(d2_final.get("status", "")).startswith("resolved"):
        break
    time.sleep(2)
check("B15 rejected path keeps charge", d2_final.get("status") == "resolved_rejected", d2_final.get("status", ""))
no_refund = next((t for t in txns()
                  if t["type"] == "refund" and t.get("linked_txn_id") == mids[2]), None)
check("B15b no refund on rejected", no_refund is None)

d3, _ = call("POST", "/disputes", {"txn_id": mids[3], "category": "merchant_error", "description": "Wrong amount."})
dm, _ = call("POST", f"/disputes/{d3['id']}/messages", {"text": "Attaching the store receipt photo."})
check("B16a evidence message added", any("receipt photo" in str(u.get("text", "")) for u in dm.get("updates", [])))
dc, _ = call("POST", f"/disputes/{d3['id']}/cancel")
check("B16b dispute withdrawn", dc.get("status") == "withdrawn", dc.get("status", ""))
time.sleep(3)

# ---------------------------------------------------------------- B17 full money audit (§88)
print("— full money audit —")
all_ids = [t["id"] for t in txns()]
all_txns = wait_terminal(all_ids, timeout=60)

# wait for the LP withdrawal to finish settling (it also moves available)
deadline_lp = time.time() + 20
lp_txns, _ = call("GET", "/lp/transactions")
while time.time() < deadline_lp and not any(lt["type"] == "withdraw_executed" for lt in lp_txns["transactions"]):
    time.sleep(2)
    lp_txns, _ = call("GET", "/lp/transactions")
positions, _ = call("GET", "/lp/positions")
pos_ccy = {p["id"]: p["currency"] for p in positions["positions"]}

finals = {c: a["available"] for c, a in accounts().items()}
deltas = {c: finals.get(c, 0) - INIT.get(c, 0) for c in set(INIT) | set(finals)}

flow = {c: 0 for c in deltas}
for t in all_txns.values():
    if t.get("is_seed"):
        continue
    typ, st = t["type"], t["status"]
    if typ in ("send", "withdraw", "card", "merchant"):
        if st == "completed":
            ccy = t["fx"]["from_currency"] if t.get("fx") else t["currency"]
            amt = t["fx"]["source_amount"] if t.get("fx") else t["amount"]
            flow[ccy] = flow.get(ccy, 0) - (amt + t["fee"])
    elif typ == "convert" and st == "completed":
        flow[t["fx"]["from_currency"]] -= t["fx"]["source_amount"] + t["fee"]
        flow[t["currency"]] += t["amount"]
    elif typ == "deposit" and st == "completed":
        flow[t["currency"]] += t["amount"]
    elif typ in ("refund", "receive") and st == "completed":
        flow[t["currency"]] += t["amount"]
for lt in lp_txns["transactions"]:
    ccy = pos_ccy.get(lt["position_id"])
    if ccy is None:
        continue
    if lt["type"] == "deposit":
        flow[ccy] = flow.get(ccy, 0) - lt["amount"]
    elif lt["type"] == "withdraw_executed":
        flow[ccy] = flow.get(ccy, 0) + lt["amount"]

audit_ok = all(abs(flow[c] - deltas[c]) == 0 for c in deltas)
detail = " ".join(f"{c}:{flow.get(c, 0) - deltas[c]:+d}" for c in sorted(deltas))
check("B17 ledger==balances per currency", audit_ok, f"mismatch[{detail}]" if not audit_ok else "exact")

# ---------------------------------------------------------------- B18 honest statuses
observed = {t["status"] for t in all_txns.values()}
HONEST = {"completed", "failed", "processing", "pending", "unknown", "held"}
check("B18 all statuses honest", observed <= HONEST, str(sorted(observed)))

# ---------------------------------------------------------------- B19 ops reconciliation
ops, _ = call("GET", "/ops/reconciliation")
check("B19a engine reports healthy", ops.get("healthy") is True, json.dumps(ops.get("conservation", [])))
check("B19b conservation zero per currency", all(c["balanced"] for c in ops.get("conservation", [])))
check("B19c projection matches ledger", all(a["balanced"] for a in ops.get("accounts", [])),
      str([a for a in ops.get("accounts", []) if not a["balanced"]])[:120])
check("B19d no stuck transactions", ops.get("stuck_past_deadline") == 0, str(ops.get("stuck_past_deadline")))

# ---------------------------------------------------------------- summary
print()
fails = [r for r in RESULTS if not r[1]]
print(f"{len(RESULTS) - len(fails)}/{len(RESULTS)} BOUNDARY CHECKS PASSED")
if fails:
    print("FAILED:")
    for n, _, x in fails:
        print(f"  - {n}  {x}")
sys.exit(1 if fails else 0)
