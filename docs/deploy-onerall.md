# Deploy Whilo at https://whilo.onerall.com

Runbook for serving the Whilo harness server on a small Linux VPS (2 vCPU /
4 GB RAM class is enough) behind Caddy automatic HTTPS. This is the
`deploy/onerall/` stack — same topology as `deploy/docker-compose.yml`, with
resource limits sized for a small VPS. Fly.io is not used.

Topology: the app binds `127.0.0.1:8799` **inside** its container only (the
loopback-trust invariant is the auth model). Caddy shares the container's
network namespace, terminates TLS for `whilo.onerall.com`, and is the only
thing published on host ports 80/443. Persistent state (engine logins,
`~/.whilo`, chats) lives in the `data` named volume mounted at `/data`.

## 0. Prerequisites you must supply

- A VPS with a public IPv4 (any provider; Hetzner CX22/CX32, DigitalOcean,
  Lightsail, etc.). Ubuntu 22.04 or 24.04.
- DNS control for `onerall.com`.
- SSH access as root or a sudo user.

No reachable server was found in this repo's configs (`~/.ssh/config` has no
host entries; `known_hosts` is hashed). Pick/provision the VPS, then continue.

## 1. DNS

In the `onerall.com` DNS provider add:

```
Type: A
Name: whilo
Value: <VPS_PUBLIC_IP>
TTL: 300 (or auto)
```

If `onerall.com` is on Cloudflare: set the record to **DNS only** (grey cloud,
not proxied). Caddy needs ports 80/443 reachable directly for its
Automatic HTTPS (HTTP-01 / TLS-ALPN-01). A proxied record still works for the
site but Caddy's certificate then depends on the edge — DNS-only is simpler
and keeps webhook ingress (`/hooks/*`) unproxied.

Verify from your laptop before touching the server:

```sh
dig +short whilo.onerall.com   # must print the VPS IP
```

## 2. Server prep

```sh
ssh root@<VPS_PUBLIC_IP>

# Docker (official convenience script; or use your distro's package)
curl -fsSL https://get.docker.com | sh
docker compose version        # must print a version

# Firewall: only the edge ports
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw enable
```

## 3. Get the code and configure

The compose file lives in the repo at `deploy/onerall/`.

```sh
# Option A — git clone (repo may be private; use a token/SSH remote you have)
git clone https://github.com/DominykASI/whilo-production.git
cd whilo-production

# Option B — rsync just the app tree from a machine that has it
# rsync -a --exclude node_modules --exclude .git ./ whilo-app/  (then cd whilo-app)

cd deploy/onerall
cp .env.example .env
# .env already defaults DOMAIN=whilo.onerall.com — edit only if needed:
#   ENGINES="@anthropic-ai/claude-code @openai/codex"   (engine CLIs baked into image)
#   WHILO_SIGNIN_EMAILS=you@example.com                  (optional email-code sign-in)
```

## 4. Start it

```sh
docker compose pull whilo && docker compose up -d    # prebuilt ghcr image
docker compose ps                                    # whilo "healthy", caddy "running"
```

If the `ghcr.io/dominykasi/whilo-production` image is private or you want the
current checkout instead of `:latest`:

```sh
docker login ghcr.io                                 # if the image is private
docker compose up -d --build                         # builds from this checkout
```

Caddy requests the Let's Encrypt certificate on its own first start — give it
~1 minute, then check:

```sh
docker compose logs caddy | tail -20                 # look for "certificate obtained"
curl -fsS https://whilo.onerall.com/api/health       # {"app":"whilo"}
curl -sI https://whilo.onerall.com/ | head -1        # HTTP/2 200 or a redirect to /pair
```

Opening `https://whilo.onerall.com` in a browser should show the pairing page.
That is correct: nothing works until you pair a device.

## 5. Post-deploy: pair devices and sign in engines

Pair a browser/device (prints a single-use code, link and QR; expires in 5
minutes):

```sh
cd ~/whilo-production/deploy/onerall    # wherever you cloned
docker compose exec whilo node dist-server/whilo.js pair --label "My MacBook"
```

Sign in the engine CLIs inside the container (same subscriptions as your
laptop; credentials persist in the `data` volume at `/data`):

```sh
docker compose exec whilo codex login --device-auth    # Codex
docker compose exec whilo claude                        # Claude Code (interactive)
docker compose exec whilo grok                         # Grok, if baked in
```

List/revoke sessions at any time:

```sh
docker compose exec whilo node dist-server/whilo.js sessions
docker compose exec whilo node dist-server/whilo.js sessions revoke <ID>
```

## 6. Smoke checks

```sh
curl -fsS https://whilo.onerall.com/api/health        # {"app":"whilo"} — unauthenticated probe
docker compose ps                                     # whilo healthy
docker compose exec whilo node dist-server/whilo.js status
```

Webhook ingress bypasses pairing by design (per-hook secrets); it is served at
`https://whilo.onerall.com/hooks/<id>` because
`WHILO_WEBHOOK_PUBLIC_URL=https://whilo.onerall.com`.

## 7. Updates and rollback

Update (prebuilt image path):

```sh
git pull                      # or just: docker compose pull whilo
docker compose up -d          # recreates only changed services; /data persists
```

Update (build-from-source path): `git pull && docker compose up -d --build`.

Rollback: check out the previous commit/tag and rebuild, or pin the image:

```sh
# pin in .env:  WHILO_IMAGE=ghcr.io/dominykasi/whilo-production:<previous-tag>
# then: docker compose up -d
```

`/data` is never touched by image changes — engine logins, chats, routines and
sessions survive restarts and rollbacks. **Never** run
`docker compose down -v` on this host: it deletes the `data` volume (all
state). `docker compose down` alone is safe.

## 8. Resource limits (already in compose.yml)

- `whilo`: `mem_limit: 3g`, `cpus: 2.0`, `pids_limit: 1024`, `shm_size: 512m`,
  `init: true` (reaps orphaned browser processes).
- `caddy`: `mem_limit: 256m`, `cpus: 0.5`.

On a 1 GB VPS, lower `mem_limit` to `768m` and avoid bot browsers; on 8 GB+
you can raise it. Chrome-based bot browsing is the main memory consumer.

## Files

- `deploy/onerall/compose.yml` — the stack (whilo + caddy, shared netns)
- `deploy/onerall/Caddyfile` — automatic HTTPS edge, `/hooks/*` passthrough
- `deploy/onerall/.env.example` — `DOMAIN`, `WHILO_PUBLIC_URL`,
  `WHILO_HTTPS_HOST`, `ENGINES`, optional sign-in mail settings
