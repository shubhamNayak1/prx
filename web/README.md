# Baserastech Field Pharma — Web (mobile-mirroring)

Next.js 15 app that mirrors the Android app screen-for-screen. On a
desktop browser it renders inside a 390 × 844 "phone frame" so what
we build here is exactly what will end up on the Android side later.

## Run locally

```bash
# 1. Backend  (in one terminal)
cd backend
cp .env.example .env       # if you haven't already
npm install
npm run dev                # listens on http://localhost:4000

# 2. Web app  (in another terminal)
cd web
cp .env.local.example .env.local
npm install
npm run dev                # http://localhost:3000
```

Open http://localhost:3000. You'll land on the login screen.

## Default accounts (dev seed)

If your local database was seeded, you can log in with:

| Role | Phone (10 digits after +91) | PIN  |
| --- | --- | --- |
| Admin           | 9000000001 | 1234 |
| Senior Manager  | 9000000002 | 1234 |
| Regional Mgr    | 9000000003 | 1234 |
| Field Persons   | 9000000011 … 9000000014 | 1234 |

In dev the OTP is printed in the backend log AND returned as `devCode`
in the request-otp response — the login screen shows it inline so
you don't need WhatsApp to be set up.

## What's here now

- Login: phone → OTP → PIN (with first-time "Set PIN" branch for
  users whose pinHash is unset).
- Home: role-aware stub with bottom nav and quick-action grid.

## Coming next

- Clients, Visit flow, Tour plans, DCR capture, Approvals, Reports.
