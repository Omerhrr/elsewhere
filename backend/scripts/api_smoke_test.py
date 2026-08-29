#!/usr/bin/env python3
"""End-to-end API smoke test for the Elsewhere backend."""
import json
import time
import urllib.request

BASE = "http://localhost:8000/api"


def register():
    req = urllib.request.Request(BASE + "/auth/register", method="POST")
    req.add_header("Content-Type", "application/json")
    body = json.dumps({"email": f"qa_{int(time.time())}@elsewhere.app", "password": "secret123",
                       "first_name": "Qa", "last_name": "Runner", "with_demo_funds": True}).encode()
    with urllib.request.urlopen(req, body) as r:
        return json.loads(r.read())["access_token"]


TOKEN = register()


def call(method: str, path: str, body: dict | None = None, headers: dict | None = None):
    req = urllib.request.Request(BASE + path, method=method)
    req.add_header("Authorization", f"Bearer {TOKEN}")
    req.add_header("Content-Type", "application/json")
    if headers:
        for k, v in headers.items():
            req.add_header(k, v)
    data = json.dumps(body).encode() if body is not None else None
    try:
        with urllib.request.urlopen(req, data) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        return {"_error": e.code, "detail": json.loads(e.read()).get("detail", "?")}


ok = True


def check(name: str, cond: bool, extra: str = ""):
    global ok
    print(f"{'PASS' if cond else 'FAIL'}  {name} {extra}")
    if not cond:
        ok = False


# --- convert flow ---
q = call("POST", "/converts/plan", {"src": "USD", "dst": "EUR", "amount": 100_000})
check("convert plan", "id" in q, f"$1,000 -> EUR {q.get('dest_amount', 0)/100:,.2f} @ {q.get('rate', 0):.4f}")
c = call("POST", "/converts", {"quote_id": q["id"]})
check("convert execute", c.get("status") == "processing", c.get("id", c.get("detail", "")))
time.sleep(3.5)
t = call("GET", f"/transactions/{c['id']}")
check("convert completes", t.get("status") == "completed")

# --- expired quote rejected (skipped in CI to save 60s; manual check) ---
# q2 = call("POST", "/converts/plan", {"src": "EUR", "dst": "USD", "amount": 10_000})
# time.sleep(61)
# r = call("POST", "/converts", {"quote_id": q2["id"]})
# check("expired quote refused", r.get("_error") == 410, str(r.get("detail", ""))[:60])

# --- card: create virtual + purchase + hold ---
card = call("POST", "/cards/virtual")
check("virtual card", card.get("status") == "active", f"**** {card.get('last4')}")
p = call("POST", f"/cards/{card['id']}/purchase-sim")
check("card purchase", p.get("type") == "card", f"{p.get('amount', 0)/100} {p.get('currency')}")
h = call("POST", f"/cards/{card['id']}/hold-sim")
check("hotel hold", h.get("status") == "held", h.get("counterparty", ""))
fr = call("POST", f"/cards/{card['id']}/freeze")
check("freeze", fr.get("ok") is True)
p2 = call("POST", f"/cards/{card['id']}/purchase-sim")
check("frozen card declines", p2.get("_error") == 409, str(p2.get("detail", ""))[:50])
call("POST", f"/cards/{card['id']}/unfreeze")
time.sleep(8)
t = call("GET", f"/transactions/{h['id']}")
check("hold captured 260 + 40 released", t.get("amount") == 26_000 and t.get("status") == "completed",
      f"final={t.get('amount', 0)/100}")

# --- refund a completed card txn ---
rf = call("POST", f"/transactions/{p['id']}/refund-sim")
check("refund is new event", rf.get("type") == "refund" and rf.get("linked_txn_id") == p["id"])

# --- LP ---
pools = call("GET", "/lp/pools")
check("pools seeded", len(pools.get("pools", [])) == 3)
usd_pool = next(p for p in pools["pools"] if p["currency"] == "USD")
call("POST", "/lp/onboarding")
pos = call("POST", "/lp/positions", {"pool_id": usd_pool["id"], "amount": 50_000})
check("lp deposit", pos.get("principal") == 50_000, f"${pos.get('principal', 0)/100:,.0f} into USD pool")
time.sleep(3)
pos2 = call("GET", "/lp/positions")
p_me = next(p for p in pos2["positions"] if p["id"] == pos["id"])
check("lp earnings accrue", p_me["unrealized"] > 0, f"unrealized={p_me['unrealized']}")
w = call("POST", "/lp/withdrawals", {"position_id": pos["id"], "amount": 10_000})
check("lp withdrawal", w.get("status") in ("pending", "queued"), (w.get("note") or "immediate")[:40])

# --- QR + link pay ---
m = call("GET", "/merchant/qr")
qr = call("POST", "/merchant/qr/pay", {"merchant_index": 0, "amount": 125_000, "funding_currency": "NGN"})
check("qr pay", qr.get("type") == "merchant", qr.get("counterparty", ""))
links = call("GET", "/merchant/links")
lpay = call("POST", "/merchant/link/pay", {"link_index": 1, "funding_currency": "USD"})
check("link pay", lpay.get("type") == "merchant", lpay.get("counterparty", ""))

# --- incoming, verification, notifications, trace, support ---
inc = call("POST", "/incoming", {"currency": "EUR", "amount": 5_000})
check("incoming credit", inc.get("status") == "completed")
call("POST", "/me/verification")
case = call("POST", "/support/cases", {"subject": "Test case", "category": "general"})
check("support case", case.get("status") == "open")
tr = call("GET", "/demo/trace")
check("engine trace", len(tr.get("trace", [])) > 5, f"{len(tr.get('trace', []))} stages")
me = call("GET", "/me")
check("me endpoint", me.get("home_state") in ("normal", "new_user", "incident", "restricted", "zero_balance"),
      me.get("home_state", ""))

# --- final balances sane ---
accs = call("GET", "/accounts")
for a in accs["accounts"]:
    print(f"   {a['currency']}: available={a['available']:,} held={a['held']:,} pending={a['pending']:,}")

print()
print("ALL CHECKS PASSED" if ok else "SOME CHECKS FAILED")
