# Elsewhere Mobile — NativeScript-Vue

The production mobile client for **Elsewhere**, built from the Mobile Master Plan.
Midnight + gold private-bank aesthetic · all Phase 1–5 surfaces · server-authoritative
financial state (the client never invents balances).

## Stack

- NativeScript-Vue 3 (`nativescript-vue@3.0.0-rc`)
- Vue 3 (Options API), TypeScript strict
- Pinia for state (`src/store/index.ts`)
- `@nativescript/core` widgets only — no paid plugins

## Run it

```bash
# 1. Start the backend (see ../backend/README.md)
cd ../backend && uvicorn app.main:app --port 8000

# 2. Point the app at it — ONE file: src/services/config.ts
#    Easiest: bash scripts/mobile_connect.sh   (detects your LAN IP, writes it, health-checks)
#    Android emulator:  http://10.0.2.2:8000
#    iOS simulator:     http://localhost:8000
#    Physical device:   http://<your-lan-ip>:8000   (same Wi-Fi as the backend)
#    Public tunnel:     bash scripts/mobile_connect.sh --tunnel  (cloudflared/ngrok)

# 3. Run
npm install
ns run android      # or: ns run ios
```

## Screens (all phases, §89)

| Area | Screens |
|------|---------|
| Onboarding §80 | Welcome (login/signup), CreateAccount, VerifyContact, SecuritySetup, Identity, Country |
| Core §7–9 | HomePanel (total value, accounts, quick actions, activity), AccountScreen (Available/Held/Pending semantics), Send (recipient → amount → live quote → review → honest result) |
| Receive/FX §10–11 | ReceiveScreen (bank details + payment requests + incoming demo), ConvertScreen (60s quote countdown, expiry enforced) |
| Funding §12–13 | Add money (bank/card/local with fee + ETA), Withdraw (payout review) |
| Activity §17–20 | ActivityPanel (filters), TransactionDetail (immutable timeline, receipt, refund, dispute), Search |
| Cards §21–31 | CardsPanel, CardNew (virtual/physical), CardDetail (freeze, controls, shipment tracking, purchase/hold sims, replace) |
| Merchant §32–35 | MerchantScreen (QR + payment links, cross-currency funding) |
| Profile §38–47 | ProfilePanel, Verification, Security & devices, Notifications, Limits, Support + CaseDetail |
| Disputes §30 | DisputeScreen (category picker + evidence), DisputeDetail (live network investigation, add evidence, withdraw) — opened from any completed card/merchant transaction |
| LP §48–59 | LPEntry, LPOnboarding (learn→eligibility→risk→terms), LPPools, LPDeposit, LPPosition (live accrual), LPWithdraw (immediate vs queued) |

## Invariants honored (§88)

- Balances only change through API-driven engine actions — never client math
- `Idempotency-Key` header on sends; duplicate taps collapse server-side
- UNKNOWN and pending are first-class statuses with "do not retry" guidance
- Quotes expire; execution against expired quotes is refused
- Fees + FX always disclosed before confirmation
- Historical transactions are immutable; refunds are new linked events
- LP positions live separately from customer balances
