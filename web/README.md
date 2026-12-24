# Baserastech Field Pharma — Web (mobile-mirroring)

Next.js 15 app that mirrors the Android app screen-for-screen. On a
desktop browser it renders inside a 390 × 844 "phone frame" so what
we build here is exactly what will end up on the Android side later.

## One-time setup: Google OAuth client ID

Both backend and web use the **same** OAuth 2.0 Web client ID.

1. Open https://console.cloud.google.com → select or create a project.
2. **APIs & Services → OAuth consent screen** → External. Fill the
   required fields; add your Gmail to "Test users".
3. **APIs & Services → Credentials → Create Credentials → OAuth
   client ID** → Application type **Web application**.
4. **Authorized JavaScript origins**: add `http://localhost:3000`.
5. Copy the Client ID.

Paste it into both:

- `backend/.env`              → `GOOGLE_CLIENT_ID=...`
- `web/.env.local`            → `NEXT_PUBLIC_GOOGLE_CLIENT_ID=...`

No client secret is needed — we only verify ID tokens, not exchange
auth codes.

## One-time setup: seed your Google email

The seed creates `admin@baseras.test` by default — Google won't let
you sign in as that. Override it with your real Gmail in
`backend/.env`:

```
SEED_ADMIN_EMAIL=itssnayak@gmail.com
```

Then re-run `npm run db:seed` (or whatever your seed command is) in
`backend/`.

## Run locally

```bash
# 1. Backend  (in one terminal)
cd backend
npm install
npm run dev                # listens on http://localhost:4000

# 2. Web app  (in another terminal)
cd web
cp .env.local.example .env.local     # add your Google client ID
npm install
npm run dev                # http://localhost:3000
```

Open http://localhost:3000. You'll land on the login screen with a
single **Sign in with Google** button.

## What's here now

- Login: single Google Sign-In button. Verifies the ID token server-side
  against `GOOGLE_CLIENT_ID`, looks up the user by verified email, and
  issues our JWT.
- Home: role-aware stub with bottom nav and quick-action grid.

## Coming next

- Clients, Visit flow, Tour plans, DCR capture, Approvals, Reports.
