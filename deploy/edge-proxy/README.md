# whilo-app-edge — Cloudflare Worker proxy for `whilo.onerall.com/app/*`

Proxies `https://whilo.onerall.com/app` and `https://whilo.onerall.com/app/*` to the
Whilo app server's tunnel origin (`UPSTREAM_ORIGIN`), stripping the `/app` prefix so
the app keeps serving its root paths (`/api/*`, `/pair`, `/assets/*`, SPA fallback).

Route precedence: `whilo.onerall.com/app*` is more specific than the hostname-level
custom domain of the production Whilo Worker (`openbot/apps/auth-api`), so this
Worker intercepts only `/app*` traffic and the production Worker is untouched.

## Files

- `worker.js` — zero-dependency proxy (~70 lines). Strips `/app`, forwards method,
  headers (minus hop-by-hop), body and query; preserves `Upgrade`/`Connection` for
  WebSockets; returns the upstream response unbuffered (SSE-safe). Sets
  `Host`, `X-Forwarded-Proto: https`, `X-Forwarded-Host: whilo.onerall.com` and
  `X-Forwarded-For` so the app's `request-auth` treats requests as proxied
  (session-gated, never loopback trust) and `isSameOrigin` matches the browser's
  `Origin: https://whilo.onerall.com` for cookie-authenticated mutations.
- `wrangler.jsonc` — worker `whilo-app-edge`, route `whilo.onerall.com/app*` on zone
  `onerall.com`, var `UPSTREAM_ORIGIN`.
- `worker.test.mjs` — `node --test` unit tests (mocked `fetch`).

## Prerequisites

1. `npx wrangler` (or `bunx wrangler`) — no local install needed.
2. A Cloudflare API token with **Workers Scripts:Edit** and **Workers Routes:Edit**
   (plus Zone read) on the account that owns the `onerall.com` zone.
3. The app server's public origin, see below.

### Credentials

A `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` pair exists encrypted in
`/home/ryantheirreal/openbot/apps/auth-api/.env.production` (dotenvx). Per repo docs
it has write access to all resources in the Whilo account — **but the zone that owns
`onerall.com` has not been confirmed to be that account** (the production Whilo
worker may live in a different CF account). Verify before deploying:

```sh
# decrypts via openbot/.env.keys — do not print the token
cd /home/ryantheirreal/openbot
bunx dotenvx run -f apps/auth-api/.env.production -fk .env.keys -- \
  sh -c 'curl -s "https://api.cloudflare.com/client/v4/zones?name=onerall.com" \
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"'
```

If `result` is empty, `onerall.com` is in another account — supply a token for that
account instead. (`.env.keys` was not present in this environment at build time, so
the zone lookup could not be run.)

## Getting `UPSTREAM_ORIGIN`

The app must be reachable on a public HTTPS origin. Options, in order of preference:

- **`whilo serve --tunnel`** — if the app's own tunnel mode prints a stable public
  URL (e.g. `https://c-xxx.openmausbot.com`), use it verbatim.
- **cloudflared quick tunnel** — `cloudflared tunnel --url http://127.0.0.1:<port>`
  prints a `https://*.trycloudflare.com` URL. Ephemeral: changes on every restart,
  so prefer a named tunnel for anything beyond smoke tests.
- **Named cloudflared tunnel** — stable `https://<tunnel>.<domain>` hostname routed
  to the app's local port.

Set it in `wrangler.jsonc` `vars.UPSTREAM_ORIGIN` (no trailing slash needed) or pass
`--var UPSTREAM_ORIGIN:https://...` at deploy time. To rotate the origin without
editing the file:

```sh
npx wrangler deploy --var UPSTREAM_ORIGIN:https://c-xxx.openmausbot.com
```

## Deploy

```sh
cd whilo/app/deploy/edge-proxy
export CLOUDFLARE_API_TOKEN=...        # token for the onerall.com zone account
export CLOUDFLARE_ACCOUNT_ID=...
npx wrangler deploy
```

Wrangler resolves `zone_name: onerall.com` from the token's account. If the token's
account differs, replace `zone_name` with `"zone_id": "<zone id>"`.

## Smoke tests

```sh
# health passthrough: /app/api/health -> upstream /api/health
curl -i https://whilo.onerall.com/app/api/health

# app shell: /app -> upstream / (SPA index.html)
curl -i https://whilo.onerall.com/app/

# hashed asset (after a build with Vite base /app/):
curl -i https://whilo.onerall.com/app/assets/<file>.js

# pair page + flow:
curl -i https://whilo.onerall.com/app/pair
# then POST a pairing code as JSON to /app/api/auth/pair (see server/index.ts)

# SSE stream stays open:
curl -N https://whilo.onerall.com/app/api/events

# WebSocket (browser devtools or `websocat`):
# wss://whilo.onerall.com/app/api/bots/<id>/browser/stream
```

Expected auth behaviour: unauthenticated API calls get `403 ... came through a proxy`
(session-gated); `/app/pair` and `/api/auth/pair` remain public for pairing; cookie
sessions work because `Host`/`X-Forwarded-Proto` make the origin `https://whilo.onerall.com`.

## Rollback

Delete the route (production Worker keeps serving the hostname):

```sh
npx wrangler deployments list          # or via dashboard
# remove route whilo.onerall.com/app* from worker whilo-app-edge:
npx wrangler delete --name whilo-app-edge   # removes worker + its routes
```

Deleting the Worker removes its routes; the apex custom domain on the production
Worker is unaffected. To keep the Worker but drop the route, delete the route in the
dashboard (Workers → whilo-app-edge → Settings → Domains & Routes).

## Vite base

The app build must use base `/app/` so emitted asset URLs arrive as `/app/assets/...`
and strip cleanly to `/assets/...` (served by `server/static-files.ts`). The SPA
fallback serves `index.html` for unknown non-API paths, so client-side routes work.
