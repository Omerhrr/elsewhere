# Elsewhere Backend — FastAPI + SQLAlchemy + Alembic

The Money Engine behind Elsewhere, implemented from the Mobile Master Plan.
Full §96 resource contract, double-entry ledger, FX quotes with expiry,
idempotent sends with honest partner states (completed / pending / UNKNOWN / failed).

## Stack

- **FastAPI** 0.128 · **SQLAlchemy** 2.0 (typed ORM) · **Alembic** migrations
- **PyJWT** auth (PBKDF2 password hashing — stdlib, zero native deps)
- SQLite by default (`data/elsewhere.db`) · Postgres-ready via env var

## Run

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install fastapi uvicorn sqlalchemy alembic pyjwt

alembic upgrade head                       # apply migrations
uvicorn app.main:app --port 8000           # start API (sweep task auto-starts)

# smoke test everything (fresh QA user, 20 checks)
python3 scripts/api_smoke_test.py
```

Postgres in staging: `export ELSEWHERE_DATABASE_URL=postgresql+psycopg://…` then
`alembic upgrade head` — no code changes.

## Architecture

```
app/
├── main.py          FastAPI app + 1s reconciliation sweep (deadline-driven)
├── config.py        env-driven settings
├── database.py      engine/session (WAL + FK pragma on SQLite)
├── models.py        §96 domain: users, accounts, transactions, quotes, recipients,
│                    cards, disputes, lp_pools/positions/transactions, notifications,
│                    devices, support_cases, limits, ledger_entries, engine_traces,
│                    idempotency_records
├── schemas.py       Pydantic request/response contract
├── auth.py          JWT + PBKDF2
├── money.py         integer minor units ONLY (§74) · rates · fee model (§62)
├── ledger.py        double-entry posting; refuses unbalanced batches (§88.1)
├── fx.py            quotes with explicit expiry (§11, §88.8)
├── simulator.py     partner-rail outcomes + deadline reconciliation sweep
├── notify.py        notifications + engine trace (§38, §98)
├── cards_logic.py   physical card shipment progression (§23)
├── locks.py         per-user money locks (serialize check-then-debit)
├── seed.py          LP pools + labelled demo funds
└── routers/         auth · me · accounts · payments · cards · disputes · comms · lp · ops · demo
```

## How money moves

1. Client requests action with `Idempotency-Key` (§66).
2. Money Engine validates balance, debits `available` atomically, records the
   transaction as `processing` with a scripted partner deadline.
3. Ledger posts balanced entries at settlement (user ↔ house ↔ partner/pool).
4. The **sweep** (asyncio, 1s tick) advances any transaction past its deadline to
   its planned outcome — completed, pending, UNKNOWN (then reconciled), or failed
   (funds restored). Because progress is deadline-based, restarts reconcile cleanly.
5. Notifications + engine trace rows are emitted at every stage; the desktop panel
   renders the trace ("the machine underneath", §98).

## Honest-state outcomes (prototype weights)

- First real send always completes (§81 first-transaction trust)
- Sends/withdrawals: ~62% completed · ~16% pending→completed · ~10% UNKNOWN→reconciled · ~12% failed (funds restored)
- Bank deposits settle pending→credited; card deposits settle fast
- Hotel hold demo: $300 held → $260 captured → $40 released (§28)

## Money-boundary guarantees (§74, §88 — proven by the test suite)

- Integer minor units only; zero/negative/fractional amounts → 422
- **Atomic check-and-debit**: `UPDATE … WHERE available >= amount` — the funds
  check and the debit are one SQL statement, so concurrent requests can never
  double-spend (verified with a 10-thread race)
- All balance movements are relative atomic updates (request paths AND the
  1s sweep) — no lost updates between engine and API
- Idempotency-Key replay collapses to the original transfer; the same key with
  a different payload → 422
- Quotes execute at most once; expired quotes → 410 (test backdoor:
  `POST /api/demo/age-quote`)
- Daily sending + conversion limits enforced before funds move (§45)
- Held funds are not spendable; hotel hold capture releases the remainder (§28)
- Refunds issue at most once per transaction — merchant refunds and dispute
  credits share one guard (§29)
- Disputes run open → investigating → awaiting_partner → resolved_refund |
  resolved_rejected, with evidence messages and withdrawal; refundable
  categories credit a NEW linked transaction (§30)
- Ledger conservation: Σ signed entries per currency == 0, and per-account
  ledger truth == available + held — surfaced live on `GET /api/ops/reconciliation`
  and the desktop Ops panel

Run the proof:

```bash
python3 ../scripts/boundary_tests.py    # 45 checks incl. 10-thread race + full money audit
python3 scripts/api_smoke_test.py    # 20 end-to-end product checks
```

## Demo endpoints

`/api/demo/trace` (engine trace) · `/api/demo/rates` · `/api/demo/incident` ·
`/api/demo/restricted` · `/api/demo/age-quote` — power the prototype's desktop
panel and Home states (§79). Not part of the production contract.
