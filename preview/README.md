# Elsewhere Preview — Next.js client

The browser client we used to preview Elsewhere. Same midnight + gold design
system as the mobile app, driven entirely by the real FastAPI backend —
server-authoritative state, 2.5s polling, live FX quotes and engine traces on
the desktop panel.

## Run

```bash
npm install
npm run dev          # http://localhost:3000  (backend must be on :8000)
```

## How routing works

- All API calls go to **same-origin `/api/*`** (`src/lib/api.ts`).
- `next.config.ts` rewrites `/api/:path*` → `http://127.0.0.1:8000/api/:path*`,
  so there is no CORS setup and the token stays in `localStorage` (`ew_token`).
- Point the rewrite elsewhere (e.g. a tunnel URL) by editing `next.config.ts`.

## Structure

```
src/
├── app/                 layout + page (single PhoneApp instance via matchMedia)
├── components/ew/       PhoneApp, DesktopPanel, primitives
│   └── screens/         Onboarding, Home, SendFlow, MoneyFlows, Cards, LP,
│                         Activity, Merchant, Profile
└── lib/                 api client, money formatting, currencies, helpers
```

`prisma/schema.prisma` is vestigial from the app template — the preview stores
nothing locally; the backend (`../backend`) is the single source of truth.
