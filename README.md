# Elsewhere

Multi-currency financial product built from the **Elsewhere Mobile Master Plan**:
a real FastAPI money engine, a NativeScript-Vue mobile client, and a browser
preview client — midnight-blue + gold private-bank aesthetic, honest
transaction states (completed / pending / UNKNOWN / failed), double-entry
ledger, FX quotes with expiry, idempotent sends.

## Repository layout

```
elsewhere/
├── backend/     FastAPI + SQLAlchemy 2.0 + Alembic money engine (port 8000)
├── mobile/      NativeScript-Vue app — all Phase 1–5 screens (iOS / Android)
└── preview/     Next.js client used for browser preview (port 3000)
```

## Quickstart

**1. Backend** (everything talks to this)

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head                    # create schema
uvicorn app.main:app --port 8000        # 1s reconciliation sweep auto-starts
```

Health check: `curl http://localhost:8000/health`

**2. Preview client** (browser, mirrors the mobile experience)

```bash
cd preview
npm install
npm run dev                             # http://localhost:3000
```

Routing: the browser calls same-origin `/api/*`; `next.config.ts` rewrites
those to `http://127.0.0.1:8000/api/*`. Start the backend first.

**3. Mobile app**

```bash
cd mobile
bash scripts/mobile_connect.sh          # writes your LAN IP into src/services/config.ts
npm install
ns run android                          # or: ns run ios
```

Android emulator → `http://10.0.2.2:8000` · iOS simulator → `http://localhost:8000`
· physical device on the same Wi-Fi → `http://<your-lan-ip>:8000`
· otherwise `bash scripts/mobile_connect.sh --tunnel` for a public URL.

## Verify

```bash
cd backend
python3 scripts/api_smoke_test.py       # 20-check end-to-end smoke test
python3 scripts/boundary_tests.py       # B01–B14 money-boundary suite (§74, §88)
```

## Invariants baked in

- Amounts are **integer minor units only** (§74) — no floats anywhere near money
- Sends are **idempotent** via `Idempotency-Key` (§66) — replays collapse to one debit
- FX quotes **expire in 60s** and are consumed exactly once (§11)
- `UNKNOWN`/`pending` are first-class states; history is immutable (§29 — refunds are new linked events)
- Every money movement writes **balanced double-entry ledger rows** (§88)
