# Walkie

A push-to-talk "walkie-talkie" app for the web (and installable as a PWA). Sign in
via Keycloak, create or join channels, and hold a button to transmit to
everyone else tuned to that channel — just like a real radio.

## How it maps to the idea

- **Accounts** — sign-in is delegated entirely to your Keycloak realm (OIDC).
- **Channels & frequencies** — every channel gets a random, unique
  `NNN.NN`-style "frequency" (e.g. `228.38`) when it's created. That
  frequency is locked to the channel forever — nobody else can spin up a new
  channel on it, even after the channel is later merged away (see below).
- **Open channels / scanning** — a channel can be marked "open," which makes
  it show up in the "scan for open channels" list for anyone to tune into
  and join. Private channels require an explicit invite/join.
- **Combining channels** — a channel owner who owns two channels can combine
  them into one new channel with its own fresh frequency. The two original
  channels are **not deleted**: their frequencies stay locked, their members
  stay put, and anyone still "tuned" to the original frequency is
  transparently routed into the combined room. This can be repeated to fold
  many small channels into one big one.
- **Priority speakers** — a channel owner can grant a member "priority."
  A priority speaker preempts whoever's currently talking (they get cut off)
  and can't themselves be preempted by a non-priority member — the closest
  practical equivalent of "always gets to speak."

## Architecture

- **`server/`** — Node.js (Express) REST API + a raw `ws` WebSocket server
  for the live audio relay. Postgres holds users, channels, and memberships.
  Push-to-talk audio is *not* WebRTC — it's short Opus/WebM chunks
  (`MediaRecorder` → WebSocket → relayed to other channel members → MSE
  playback). That's a deliberate simplification: PTT is inherently
  one-speaker-at-a-time, so a low-complexity relay is enough and needs no
  media server/TURN infrastructure to self-host.
- **`client/`** — React + Vite, installable as a PWA (manifest + service
  worker via `vite-plugin-pwa`), styled as a dark "radio display" UI.

A native mobile app isn't included yet — the PWA is installable on
iOS/Android home screens today, and a React Native/Capacitor wrapper reusing
the same backend would be the natural next step.

## Running it locally

### 1. Database

```bash
docker compose up -d postgres
```

### 2. Backend

```bash
cd server
cp .env.example .env   # fill in KEYCLOAK_ISSUER / KEYCLOAK_CLIENT_ID
npm install
npm run dev             # http://localhost:4000
```

The Postgres schema is created automatically on boot (`schema.sql`).

### 3. Frontend

```bash
cd client
cp .env.example .env   # fill in VITE_KEYCLOAK_URL / REALM / CLIENT_ID
npm install
npm run dev             # http://localhost:5173
```

## Keycloak setup

This app expects an existing Keycloak realm. You'll need:

- A **realm** (`KEYCLOAK_ISSUER` / `VITE_KEYCLOAK_REALM`).
- A **public client** for the frontend (`VITE_KEYCLOAK_CLIENT_ID`) with:
  - Valid redirect URIs: `http://localhost:5173/*` (and your real domain)
  - Web origins: `http://localhost:5173` (and your real domain)
  - Standard flow enabled, PKCE (`S256`)
- The backend just verifies bearer JWTs against the realm's JWKS
  (`KEYCLOAK_ISSUER` + `KEYCLOAK_CLIENT_ID`) — no client secret needed since
  the frontend is a public client.

Until real values are filled in, both apps boot fine: the frontend shows a
"Keycloak isn't configured yet" screen instead of a login button, and any
API call without a valid token gets a 401.

## Notes / next steps

- Priority contention between two priority speakers on the same channel is
  first-come-first-served today; a queue or supervisor override would be a
  reasonable follow-up.
- Merging is restricted to channel owners who own both channels being
  combined.
- Audio quality/latency is fine for push-to-talk over a WebSocket relay, but
  if you want radio-grade latency later, swap the relay for WebRTC + an SFU
  (e.g. LiveKit) — the REST/channel model doesn't need to change.
