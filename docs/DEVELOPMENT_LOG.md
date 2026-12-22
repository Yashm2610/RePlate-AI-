# RePlate-AI — Development Log

Living record of completed work, decisions, open issues and next steps.
Resume work from **"Next steps"** at the bottom.

---

## Status snapshot (2026-12-20)

| Area | State |
|---|---|
| Backend tests | 154 passing on SQLite and PostgreSQL (`cd backend && pytest`) |
| Frontend | type check passing (`npx tsc -b`); unit tests `npm test`; browser E2E `npm run e2e` |
| Branch | `feature/production-backend` (not pushed) |
| Current phase | Master brief phases 1–13 done; awaiting owner input (payments) |

---

## Completed

### Phase 0 — Audit (done)
Full repository audit. Key findings: no auth, SQLite on ephemeral disk, timezone bug,
open status PATCH, accept race, hard-coded NGO-102, fabricated impact numbers,
per-NGO distance not computed, no tests, Gemini key documented but unused.

### Phase 1 — Backend foundation (done, commit `8fca531`)
- Config via env (`app/config.py`); `ENV=production` disables demo conveniences.
- DB: SQLAlchemy 2, UTC-aware datetimes, SQLite FKs on, Postgres support, Alembic
  migrations (`backend/migrations`), constraints, enums, indexes.
- Models: User, NGO, NGOCategory, Donation, DonationRequest (claim), RescueRecord,
  DonationStatusEvent (audit trail).
- Auth: scrypt password hashing, JWT access tokens, role dependencies, register/login,
  demo-login (DEMO_MODE only), NGO verification by admin.
- Lifecycle state machine with compare-and-set (concurrent accept safe), per-role rules.
- Matching: haversine per NGO, eligibility rules, remaining daily capacity, ETA check.
- Expiry: lazy sweep + admin endpoint; category max pickup windows.
- Real impact stats (no offsets); consistent error shape; request IDs; health check w/ DB.
- 74 pytest tests incl. migration/model drift check.
- Frontend shim: bearer token + demo login in `api.ts`, role switcher, terminal statuses.

**Verified:** pytest, tsc, live uvicorn run replaying the frontend flow per role,
Postgres DDL rendered offline (not run against a live Postgres yet).

### Phase 2 — Authentication completion (done)
- **Sessions:** access JWT now 15 min and carries `ver` (user `token_version`). Opaque refresh
  tokens (`refresh_tokens`, SHA-256 hash stored only), rotated on every `/auth/refresh`,
  compare-and-set against concurrent use; reuse of a rotated token revokes the whole family.
- **Logout:** `/auth/logout` revokes the session family (works with an expired access token);
  `/auth/logout-all` revokes all refresh tokens and bumps `token_version`, killing every
  access token immediately.
- **Email verification / password reset:** single-use hashed tokens (`auth_tokens`), newest token
  per purpose wins, expiry (48 h / 60 min). Reset sets the new password, marks the email verified
  and ends all sessions. Reset request answers identically for unknown emails.
  `REQUIRE_EMAIL_VERIFICATION` (default on in production) blocks writes for unverified non-admins.
- **Mail adapter** `app/mailer.py`: console | file | smtp | memory (tests). Never raises into requests.
  Startup warns if production uses console/file mail.
- **Rate limiting** `app/ratelimit.py`: sliding window counting failures only; 5 per email,
  20 per IP per 5 min on `/auth/login` and `/auth/token`; 3 mails / 15 min per address and per IP.
  `429` + `Retry-After`. In-process (per worker) until Redis lands in Phase 6.
- **Migration 0002** (data-safe: adds tables + nullable/defaulted columns). Existing users stay
  unverified (no fake backfill), and their pre-upgrade tokens stay valid (`ver` defaults to 0).
  Fixed `migrations/env.py`: SQLite FK enforcement is suspended during migrations (batch table
  rebuilds failed on downgrade) and checked with `PRAGMA foreign_key_check` afterwards.
- **Frontend session layer** (`src/services/api.ts`): stores token pair (`replate_ai_session_v2`),
  refreshes 30 s before expiry with a single in-flight refresh, retries once on 401, clears the
  session and notifies listeners on failure, syncs sign-out across tabs; typed `auth` client
  (login, register, demo, logout, logout-all, me, verify, resend, reset).

**Verified:** pytest 95 passed (21 new in `tests/test_sessions.py`); `npx tsc -b` OK; migration
upgrade → downgrade → upgrade on a copy of the real dev DB (6 users / 11 donations / 6 NGOs
preserved); app started against an old-schema DB copy auto-migrated, then demo login, refresh,
reuse detection, login lockout (6th attempt 429) and reset email all behaved as expected.

**Decision — token storage:** frontend and backend are on different sites (`*.onrender.com` is on
the public-suffix list), so an httpOnly refresh cookie would be a third-party cookie that
Safari/Chrome block. Tokens are kept in localStorage instead; XSS exposure is mitigated by short
access tokens, rotation with reuse detection, and logout-all. Revisit if both move under one domain.

### Phase 3 — Frontend auth, real data & redesign (done)
- **Tooling note:** React Bits / 21st.dev / Motion MCP servers were *not* connected during this
  phase, so none were used here. Added only the `motion` npm package (React 18 compatible) for
  transitions; React Bits was not added (its effects need gsap/three, unnecessary here).
  21st.dev was connected later and used for the animated stats / scroll timeline and the
  design check (see "UI: animated live stats" and the forest + lime refresh below).
  React Bits and the Motion MCP server were never used.
- **Design system:** tokens in `tailwind.config.js` + `src/index.css` (paper/forest/warm palette,
  signal colours reserved for meaning, focus rings, reduced-motion override);
  primitives in `src/components/ui.tsx` (Button, Badge, Card, Stat, Field with aria wiring,
  accessible Modal with focus trap/Esc, Tabs, Alert, Empty/Error/Skeleton states).
  `MotionConfig reducedMotion="user"` respects `prefers-reduced-motion`.
- **Routing:** dependency-free hash router (`src/router.tsx`) with deep links, back/forward,
  role-guarded routes, `?next=` return after sign-in, email links (`/?verify_email=`) mapped in.
- **Auth UI:** sign in (+ labelled demo accounts), register donor/NGO (NGO details, pending
  verification), forgot/reset password, verify email, verification banner, account page
  (resend, reset link, sign out everywhere), session-expiry redirect.
- **Real data only:** pages rebuilt on backend responses (types mirror the schemas): donor
  dashboard (own donations, create/edit/cancel), NGO queue (server priority, filters, accept),
  NGO rescues (schedule/collect/deliver), NGO profile (PATCH), admin overview/donations/NGO
  verification/expiry sweep, donation detail (progress, server safety checklist, server NGO
  matches, audit history), impact page with methodology. Polling (20–120 s) until Phase 5 WebSockets.
- **Removed fabrication:** `mockData.ts`, client engines with hard-coded NGOs
  (`matchingEngine`, `rescueRadar`, `urgencyEngine`, `engineTests`), "Inspected Safe" tags,
  stock photos, fixed NGO-102, fake donor names, `alert()` ESG audit. Estimates are labelled.
- **Assistant:** rule-based, answers from live API data (server urgency + matching), labelled
  "no language model".
- **Backend:** `GET /api/donations?ngo_id=` filter (+ test); mailer sends 7/8-bit text so links
  survive in .eml files.

**Verified:** pytest 96 passed; `npx tsc -b` + `npm run build` OK; headless Chrome (CDP) run against
a live API + Vite on a seeded scratch DB: landing live numbers, route guard, NGO demo → accept →
schedule → collect → deliver with activity log, assistant, sign-out, donor create (client
validation + server error surfacing), admin pages, impact, UI registration → emailed link →
verified, mobile 390 px layouts; zero console errors. The run found and fixed: an effect returning
`scrollIntoView()`'s Promise (crash on drawer close), double-submit race between lifecycle
buttons (now disabled while pending; the server's compare-and-set correctly returned 409).

### Phase 5 — notifications, transactional outbox, live updates (2026-12-18)
- **Outbox:** `outbox_events` (monotonic id, topic, JSON payload) written in the *same transaction*
  as every lifecycle change (`record_event`) and donation create/edit. A row exists iff the change
  committed; rejected/raced transactions (409) leave none (tested). Consumers keep their own
  cursor (dedupe by id); rows are pruned after `OUTBOX_RETENTION_HOURS` (72).
- **Inbox:** `notifications` table; donor + all active staff of involved NGOs (claiming, offered,
  or just-withdrawn) are notified, never the actor. `GET /api/notifications`,
  `POST /api/notifications/{id}/read`, `POST /api/notifications/read-all` (owner-only, 404 otherwise).
- **WebSocket** `/api/ws`: token sent in the first frame (not the URL → not in access logs),
  origin checked against `CORS_ORIGINS` (4003), closed with 4001 when the access token expires so
  the client reconnects with a fresh one; ping/pong, idle timeout. In-process `OutboxDispatcher`
  (one per API worker, own cursor → correct with several workers) pushes `notification` to the
  recipient only and `donation.changed` to everyone (donor id stripped). `REALTIME_ENABLED`,
  `OUTBOX_POLL_SECONDS`. New dependency: `websockets` (uvicorn needs it for WS).
- **Frontend:** `services/realtime.ts` (backoff + jitter reconnect, follows sign-in/out, reconnects
  on wake/online); `useResource({ live })` refreshes on matching events, slows polling to a
  3-minute re-sync while live and re-fetches after a reconnect, otherwise keeps normal polling.
  Header bell (unread badge, list, mark all read, links to the donation) and a "Live updates on /
  Refreshing periodically" hint. Toasts: identical ones collapse with a ×N count, max 3 shown,
  notification toasts link to the donation.
- Migration `0004` is additive only.

**Verified:** pytest 120 passed (12 new in `test_notifications.py`); `tsc` + `npm run build` OK;
migration 0001→0004 → 0003 → 0004 on a copy of the dev DB, all rows preserved; headless Chrome on
a scratch DB: donor page updated without reload ~1.1 s after an NGO accepted via the API, bell went
to 1 unread, pickup+delivery produced 3 toasts (cap held), inbox listed all three, mark-all-read
cleared it; zero console errors. The first run (before installing `websockets`) also showed the
fallback: WS got 404, client backed off silently and pages kept polling.

**Not done / limits:** no email notifications (in-app only; mailer exists for auth mail);
`/api/ws` is not covered by rate limiting; multi-instance fan-out relies on each instance polling
the shared DB (fine at this scale; Redis pub/sub is an option in Phase 6).

### Phase 6 — background jobs (2026-12-20)
- `app/worker.py`: Celery app + beat schedule (expiry sweep 60 s, pickup reminders 60 s,
  notification emails 15 s). Tasks wrap plain functions in `services/jobs.py`; all idempotent,
  `acks_late`. Run worker and beat as separate processes (`-B` is unsupported on Windows).
- `consume_outbox(db, consumer, handler)`: per-consumer cursor in `consumer_cursors` (migration
  0005), row-locked, committed with the handler's writes → at-least-once, resumes after crashes.
- Pickup reminders: one per donation to the collecting NGO's staff when the deadline is within
  `REMINDER_MINUTES_BEFORE_DEADLINE` (60). Optional emailed copies of notifications
  (`NOTIFICATION_EMAILS=true`, default off) through the existing mailer.
- `REDIS_URL`: rate limits move to Redis sorted sets (shared by all workers); any Redis error →
  in-memory fallback for 30 s. `/health` reports `redis: ok | unreachable | not_configured` and
  stays healthy without it. Donation endpoints never touch Redis or Celery.

**Verified:** pytest 129 passed (9 new). Against a real Redis 7 container: two limiter instances
shared one window (blocked with retry-after); Celery worker + beat on a scratch DB ran all three
schedules, sent exactly one reminder for a claim due in 30 min, email consumer cursor reached the
latest outbox id.

### Phase 7 — n8n / signed webhooks (2026-12-20)
- `services/webhooks.py`: `webhooks` outbox consumer → `webhook_deliveries` (migration 0006,
  unique per event × URL, so replays never duplicate) → POST with `X-RePlate-Event-Id` and
  `X-RePlate-Signature: t=…,v1=HMAC-SHA256(secret, "t.body")`; exponential backoff, `failed`
  after `WEBHOOK_MAX_ATTEMPTS`. Only `WEBHOOK_TOPICS` (default `donation.changed`) are sent.
  Config validated at startup (secret ≥16 chars, http(s), https-only in production). Stdlib HTTP,
  no new dependency. Celery task `replate.webhooks` every 15 s.
- `GET /api/admin/webhooks/deliveries` for admins.
- `integrations/n8n/`: importable workflow that verifies the signature (constant time, 5-min
  replay window) before running anything, plus README.

**Verified:** pytest 135 passed (6 new, incl. a real local HTTP receiver verifying the signature).
Real n8n container: workflow imported + published; RePlate delivery → 200, forged and
wrong-secret signatures → 401.

### Phase 8 — donation photos (2026-12-20)
- `app/storage.py`: `LocalStorage` (dev: `backend/uploads`, served at `/media`) or `S3Storage`
  (boto3, any S3-compatible endpoint) via `STORAGE_BACKEND`, `S3_*`, `API_PUBLIC_URL`.
- Validation by magic bytes only (JPEG/PNG/WebP; SVG/GIF refused whatever the filename or
  Content-Type says), 5 MB cap enforced while reading. EXIF/XMP (JPEG APP1–15) and PNG
  eXIf/tEXt/zTXt/iTXt are stripped so phone GPS data is not published. WebP metadata is not
  stripped yet.
- `POST /api/uploads/images` (donor/admin) → `uploaded_images` (migration 0007). Creating/editing a
  donation with that URL attaches it (only the uploader, the donation's donor or an admin);
  replaced photos are released. Hourly `replate.orphan_images` deletes unattached uploads > 24 h.
- Frontend: optional drag-and-drop `PhotoPicker` with preview/replace/remove in the donation form.

**Verified:** pytest 145 passed (10 new: EXIF stripped, PNG text removed, SVG/GIF/empty/oversize
refused, roles, attach/replace/cleanup, cross-user attach blocked, `/media` serving); tsc + build OK.
S3 backend verified against SeaweedFS (S3 API, boto3 path-style): upload → anonymous public GET 200
with `image/jpeg` + immutable cache header and EXIF removed; anonymous bucket listing 403; delete → 404.
`minio/minio` is no longer pullable from Docker Hub or Quay (pull denied / 401 on 2026-12-20), so the
local S3 server for compose is SeaweedFS (Apache-2.0) instead of MinIO.

### Phase 9 — assistance services, rule-based (2026-12-20)
No language model (owner decision). Every output says `source: rules|statistics` and its method.
- `POST /api/ai/parse-donation` (donor/admin): keyword/regex extraction of food name, category,
  quantity + unit, temperature, pickup place and "within N hours" deadline. Each field returns the
  exact `evidence` text; defaults (e.g. usual temperature for a category) carry a "confirm" note;
  unknown fields are listed in `missing`, storage details are never filled; window-too-long and
  "say how it was kept" warnings. No confidence scores.
- `GET /api/ai/forecast` (admin): same-weekday average of the previous 4 weeks; refuses
  (`insufficient_data`) below 28 days / 30 donations; returns a real back-test MAE over the last 7 days.
- `GET /api/ai/anomalies` (admin): possible duplicates (same donor + category, similar name within
  3 h), implausible quantities (>2000 kg or >5000 estimated meals), perishables without storage
  details. Flags mean "look at this", not "wrong".
- Frontend: "Describe it in one sentence" box in the new-donation form fills fields and shows
  where each value came from.

**Verified:** pytest 152 passed (7 new: extraction with evidence, labelled defaults, window warning,
roles, forecast refusal, weekday pattern with MAE 0 on synthetic data, anomaly rules); tsc OK.

### Phase 10 — admin analytics (2026-12-20)
- `GET /api/admin/analytics?days=7..365`: totals by outcome, success rate, median minutes to accept
  and accept→delivered (from status events, with sample sizes), daily series (posted by listing
  day, delivered/failed by outcome day), breakdowns by category and pickup area. Impact split into
  **delivered** (rescue records), **reported recipients** (only NGO-typed numbers, with coverage
  "n of m deliveries") and **pipeline estimate** (open donations, labelled not rescued).
- `/app/analytics` (admin nav): window switcher, stat tiles, SVG trend chart (crosshair tooltip,
  table view), stacked outcome bars per category/area with hover values, impact cards with their
  basis, forecast card (shows the "not enough history" message instead of a guess) and anomaly
  flags linking to donations. Colours: validated categorical slots (blue/aqua/orange pass the CVD
  and normal-vision checks); every value is also printed and a table view exists because orange
  and aqua are under 3:1 contrast.

**Verified:** pytest 154 passed (2 new); tsc OK; headless Chrome against a seeded scratch DB:
analytics renders real counts, tooltip reads "Dec 20 · Posted 11 · Delivered 2 · Expired or refused 0",
table view 30 rows; donor quick-fill filled food/category/temperature/qty/unit/address/deadline
with evidence chips; zero console errors.

### Phase 11 — DevOps (2026-12-20)
- `backend/Dockerfile` (python:3.11-slim, non-root uid 10001, `/health` healthcheck, uvicorn with
  proxy headers); root `Dockerfile` builds the SPA (`VITE_API_URL` build arg) and serves it from
  nginx (`deploy/nginx.conf`: SPA fallback, `nosniff`/`DENY`/referrer headers, immutable assets).
- `docker-compose.yml`: postgres 16, redis 7 (neither publishes a port), SeaweedFS S3 + one-shot
  bucket init (`backend/scripts/init_bucket.py`; anonymous users may only read objects), api,
  worker, beat, web, and n8n under the `automation` profile. Published ports bind to 127.0.0.1 and
  are configurable; required secrets use `${VAR:?}` so compose refuses to start without them.
  Template: `deploy/compose.env.example` (the real `deploy/compose.env` is git-ignored).
- Optional Sentry (`SENTRY_DSN`, `send_default_pii=False`); `TEST_DATABASE_URL` lets the suite run on PostgreSQL.
- `.github/workflows/ci.yml`: backend tests on SQLite and PostgreSQL (plus alembic up/down/up on
  Postgres), frontend type-check + build, pip-audit / npm audit, docker image builds + `compose config`.

**Verified:** full stack built and started from the compose file (scratch ports/env):
api/postgres/redis healthy, `/health` → database ok, redis ok; **first run on real PostgreSQL** —
all 7 migrations applied, seed loaded; worker + beat executing schedules; photo upload via API
stored in SeaweedFS (public GET 200, immutable cache, PNG text metadata stripped, anonymous listing
403). Found and fixed: nginx dropped the security headers because `add_header` in a `location`
replaces inherited ones — now repeated per location and checked on `/`, deep routes and assets.
Redis restarted mid-run: the worker reconnected on its own in ~6 s. Browser E2E
(`e2e/rescue-flow.mjs`) passed against the containers. pytest 154 passed on SQLite **and** on
PostgreSQL 16. Test stack and volumes removed afterwards.

### Phase 12 — Kubernetes manifests (2026-12-20, optional target)
- `deploy/k8s/`: namespace, ConfigMap, Secret **template only** (`02-secret.example.yaml`, real
  values never committed), migration Job, api Deployment+Service (2 replicas, readiness/liveness on
  `/health`, resource limits, non-root, read-only root FS), Celery worker and a single-replica beat
  (`Recreate` strategy so two schedulers never run), web Deployment+Service, Ingress (WebSocket
  timeouts for `/api/ws`, 6 MB body limit for photo uploads). PostgreSQL/Redis/S3 are expected as
  managed services. `deploy/k8s/README.md` gives the apply order.
- `.gitattributes`: shell scripts, Dockerfiles and `deploy/` keep LF so container entrypoints work
  from a Windows checkout.

**Verified:** kubeconform (strict) — 11 resources in 8 files valid. Not applied to a live cluster
(none available here).

### Phase 13 — frontend tests & E2E (2026-12-20)
- Vitest + Testing Library + jsdom (`vitest.config.ts`, `src/test/setup.ts` with no-op WebSocket,
  `scrollTo` and IntersectionObserver stubs). `npm test` covers utils, the next-step guide, toast
  de-duplication, QuickFill (evidence chips), PhotoPicker (type refusal, upload, remove) and
  `useResource` (stale-response handling, live refresh). CI runs `npm test`.
- `e2e/rescue-flow.mjs` (`npm run e2e`, no extra deps — headless Chrome over DevTools): donor
  offers a donation → NGO accepts via the API while the donor's page must update **live** →
  NGO schedules pickup, answers the inspection checklist (Take food disabled until answered),
  confirms delivery → API status `delivered`, zero console errors. Needs a running seeded stack
  with `DEMO_MODE=true`; not in CI yet (it needs the compose stack).

**Verified:** `npm test` 9 tests passed; E2E passed against the Phase 11 compose stack (acceptance
appeared on the donor page in 345 ms). First real run found a script bug (clearing `localStorage`
on `about:blank`), fixed.

### UI: livelier landing and stat tiles (2026-12-20)
Built from two 21st.dev components (structure and behaviour adapted, project tokens kept):
- `NumberTicker` (from "Number Ticker", @danielpetho): headline numbers count up when scrolled into
  view and **glide from the old figure to the new one** when live data refreshes. Used on the
  landing live stats and the Impact, Admin overview, Analytics and Donor dashboard tiles — always
  real API values. Screen readers get only the final value; reduced-motion users see it directly.
- Landing "How a rescue works" (from "Vertical How It Works Timeline", @ln-dev7): numbered rail
  with a fill that tracks scroll, sticky intro column, a 4th step stating that impact counts only
  confirmed deliveries; landing stats refresh on live events (60 s poll fallback) with a pulse dot.
- 21st `check`: no errors; kept `motion` (already the app's animation library, needed for
  scroll-linked/count animations) and the app's uppercase eyebrow style.

**Verified:** tsc OK; `npm test` 12 passed (3 new ticker tests: final value for assistive tech,
count to real value, glide on update); production build OK; headless Chrome on a seeded scratch
API: tickers end on the API's exact figures (190 / 238 / 100%), rail fills on scroll, no mobile
horizontal overflow at 390 px, zero console errors.

### UI: "fresh forest + lime" refresh (2026-12-20)
Reviewed every screen for all three roles (desktop + 390 px) in a running app, then restyled the
shared design system so every page picks it up:
- Tokens: a lime accent (always paired with forest-950 text, ~14:1), `glow` shadow, `float`
  animation; utilities `.text-marker` (highlighter underline), `.bg-aurora`, `.bg-dots`, `.card-hover`.
- Components: pill buttons (new `accent` variant), 16 px cards with hover lift, bolder page headers
  with a pill eyebrow, stat tiles with icon chips, spring pill tabs with count bubbles, dotted empty states.
- Shell: dark forest sidebar with a lime active pill and lime logo mark; blurred top bar.
- Landing: two-column hero with a **live pickup queue** (`LiveQueuePreview`: the three real available
  donations with the nearest deadlines from the public API; says so when empty), marker headline,
  lime CTA, restyled timeline, principles and CTA band.
- Sign-in/register: the empty left panel now shows the same live queue; role picker and demo box restyled.
- Copy: backend `source` tags shown as readable names (`sourceLabel`, e.g. "Rule-based engine").

**Bugs found while checking and fixed:** brand text split by flex gap; mobile landing overflowed
(decorative layer + a grid column sized to no-wrap content) — fixed with `minmax(0,1fr)` and
`overflow-x-clip`; the meals ticker never started on mobile because its in-view margin also
inset the left edge (narrow "0" near the edge never intersected) — margin is now vertical only.

**Verified:** screenshot tour of 17 screens before/after (all roles, desktop + mobile), no mobile
overflow on any checked page, tickers reach the API values on mobile, zero console errors;
tsc OK; `npm test` 13 passed (new `sourceLabel` test); production build OK; 21st `check` no errors.

### Vercel deployment support (2026-12-22)
Owner chose: website and FastAPI backend both on Vercel, data in Neon Postgres (Vercel Marketplace),
demo data + demo logins on.
- **Backend** = Vercel project with root `backend/`; Vercel loads `app/main.py` (FastAPI) as one
  function. `backend/vercel.json` sets `maxDuration` 60 s and keeps tests/scripts out of the bundle.
  Startup (lifespan) still runs Alembic upgrade + idempotent seed on cold start.
- **No WebSockets on Vercel Functions** → backend `REALTIME_ENABLED=false`, frontend built with
  `VITE_REALTIME_ENABLED=false` (new switch in `realtime.ts`); pages fall back to their polling.
- **Read-only filesystem, no S3 yet** → new `STORAGE_BACKEND=none`: uploads return
  `503 uploads_disabled` ("post the donation without a photo"), orphan cleanup is a no-op.
  New test `test_uploads_disabled_returns_clear_error`.
- Backend pytest 155 passed; tsc OK; `npm test` 13 passed; build with realtime off OK.
- **Live (2026-12-22):** website https://replate-ai-three.vercel.app, API
  https://replate-ai-api.vercel.app (team "Yash Mathur's projects"; both deploy from `main` on push).
  Neon database `replate-ai-db` connected to the API (`DATABASE_URL` injected by the integration);
  JWT secret generated and stored as a sensitive Vercel variable. The API project also received
  Neon's other variables (PG*, POSTGRES_*, NEON_*, AWS_*); the app only reads `DATABASE_URL`.
  Verified: `/health` reports database ok; 6 seeded donations, impact stats served; demo sign-in
  works for donor/NGO/admin; CORS allows only the website; browser tour of landing, sign-in, and
  donor/NGO/admin pages loads real data with no console errors and no mobile overflow.
  Note: seeded pickup deadlines are relative to the first seed, so demo donations expire within
  about a day; re-seeding needs `python seed.py --reset` run against the Neon `DATABASE_URL`.

---

## Phased plan for the master brief

Ordered by value and dependency. Each phase ends with tests + log update + commit.

| # | Phase | Scope | Needs from owner |
|---|---|---|---|
| 1 | Backend foundation | ✅ done | — |
| 2 | Auth completion | ✅ done — refresh tokens + logout (token revocation), email verification, password reset (token table), rate-limit login | Email provider choice (SMTP creds) — dev uses console mailer |
| 3 | Frontend auth & real data | ✅ done — login/register pages, protected routes, role-based nav, remove hard-coded org names / fake metrics, loading/empty/error states, fix field mismatch & safety default text | — |
| 4 | Lifecycle v2 | ✅ done — add MATCHED, REJECTED, rename PICKED_UP/DELIVERED (migration maps collected→picked_up, completed→delivered; API aliases kept), NGO reject, delivery confirmation, food-safety records, preparation time | Confirm status renames |
| 5 | Notifications | ✅ done (email notifications deferred) — `notifications` table + in-app API, idempotent outbox (unique event key), email via provider; WebSocket push with polling fallback | — |
| 6 | Background jobs | ✅ done — Redis + Celery worker/beat consuming the outbox: expiry checks, reminders, analytics; core transactions stay synchronous | — |
| 7 | n8n | ✅ done — signed (HMAC) outbound webhooks from the outbox, retry/dedupe, docker-compose n8n, documented workflow JSON exports | — |
| 8 | Images | ✅ done — S3-compatible/Cloudinary storage adapter, upload endpoint, type/size validation, cleanup | Provider + credentials |
| 9 | AI services | ✅ done (rule-based, no LLM per owner decision) — NL donation assistant (LLM, configurable, schema-validated, rule fallback); demand forecasting (only with sufficient history, reports metrics); anomaly detection (duplicate/unrealistic rules first) | LLM provider + key |
| 10 | Admin analytics | ✅ done — city-wise, trends, expired, estimated vs verified impact labels | — |
| 11 | DevOps | ✅ done — Dockerfiles, compose (api, web, postgres, redis, worker, beat, n8n), GitHub Actions (tests, build, lint, pip-audit/npm audit, docker build), Sentry (optional, env-gated) | — |
| 12 | Kubernetes (optional) | ✅ done (validated, not cluster-tested) — manifests: deployments, services, configmap, secret template, probes, limits, ingress | — |
| 13 | Frontend tests & E2E | ✅ done — Vitest + Testing Library; integration flow donor→NGO→delivery | — |

### Architectural guardrails
- FastAPI + Postgres are the source of truth; Redis/Celery/n8n are *consumers* of a
  transactional outbox, so donation operations never depend on them being up.
- AI never decides food safety; every model output is labeled with its source and
  only reports metrics that were actually computed.
- No secrets in the frontend or repo; all via environment variables.

---

## Open issues / known limitations
- No geocoding: frontend-created donations lack coordinates (matching falls back to donor-reported distance).
- Rate limits are per process unless `REDIS_URL` is set.
- Email delivery needs SMTP settings; without them links go to the console/file mailer.
- Browser E2E is not in CI (needs the compose stack); run `npm run e2e` against a seeded stack.
- Vercel deployment: no live WebSocket updates (polling only) and photo uploads off until S3-compatible storage is configured; no Celery worker/beat there (expiry runs lazily on reads; reminders and webhook retries need a worker).

## Owner decisions (2026-12-14)
- Lifecycle: **rename via migration** (collected→picked_up, completed→delivered, add matched/rejected), old names kept as API aliases.
- Images: **S3-compatible** storage (MinIO locally, S3/R2 in production). 2026-12-20: MinIO images no longer downloadable → SeaweedFS used locally.
- Email: no provider chosen → console/file mailer in dev; SMTP adapter left configurable.
- AI assistant LLM: none chosen → rule-based structuring only; LLM adapter stays disabled until a provider is approved.
- Pace: commit each phase, continue phase by phase.

## Next steps
1. Owner input still needed: payment flows (who pays whom, which provider) before anything is built.
