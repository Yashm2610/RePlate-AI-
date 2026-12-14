# RePlate-AI — Development Log

Living record of completed work, decisions, open issues and next steps.
Resume work from **"Next steps"** at the bottom.

---

## Status snapshot (2026-12-14)

| Area | State |
|---|---|
| Backend tests | 95 passing (`cd backend && pytest`) |
| Frontend type check | passing (`npx tsc -b`) |
| Branch | `feature/production-backend` (not pushed) |
| Current phase | Phase 3 — frontend auth, real data, redesign |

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

---

## Phased plan for the master brief

Ordered by value and dependency. Each phase ends with tests + log update + commit.

| # | Phase | Scope | Needs from owner |
|---|---|---|---|
| 1 | Backend foundation | ✅ done | — |
| 2 | Auth completion | ✅ done — refresh tokens + logout (token revocation), email verification, password reset (token table), rate-limit login | Email provider choice (SMTP creds) — dev uses console mailer |
| 3 | Frontend auth & real data | login/register pages, protected routes, role-based nav, remove hard-coded org names / fake metrics, loading/empty/error states, fix field mismatch & safety default text | — |
| 4 | Lifecycle v2 | add MATCHED, REJECTED, rename PICKED_UP/DELIVERED (migration maps collected→picked_up, completed→delivered; API aliases kept), NGO reject, delivery confirmation, food-safety records, preparation time | Confirm status renames |
| 5 | Notifications | `notifications` table + in-app API, idempotent outbox (unique event key), email via provider; WebSocket push with polling fallback | — |
| 6 | Background jobs | Redis + Celery worker/beat consuming the outbox: expiry checks, reminders, analytics; core transactions stay synchronous | — |
| 7 | n8n | signed (HMAC) outbound webhooks from the outbox, retry/dedupe, docker-compose n8n, documented workflow JSON exports | — |
| 8 | Images | S3-compatible/Cloudinary storage adapter, upload endpoint, type/size validation, cleanup | Provider + credentials |
| 9 | AI services | NL donation assistant (LLM, configurable, schema-validated, rule fallback); demand forecasting (only with sufficient history, reports metrics); anomaly detection (duplicate/unrealistic rules first) | LLM provider + key |
| 10 | Admin analytics | city-wise, trends, expired, estimated vs verified impact labels | — |
| 11 | DevOps | Dockerfiles, compose (api, web, postgres, redis, worker, beat, n8n), GitHub Actions (tests, build, lint, pip-audit/npm audit, docker build), Sentry (optional, env-gated) | — |
| 12 | Kubernetes (optional) | manifests: deployments, services, configmap, secret template, probes, limits, ingress | — |
| 13 | Frontend tests & E2E | Vitest + Testing Library; integration flow donor→NGO→delivery | — |

### Architectural guardrails
- FastAPI + Postgres are the source of truth; Redis/Celery/n8n are *consumers* of a
  transactional outbox, so donation operations never depend on them being up.
- AI never decides food safety; every model output is labeled with its source and
  only reports metrics that were actually computed.
- No secrets in the frontend or repo; all via environment variables.

---

## Open issues / known limitations
- No geocoding: frontend-created donations lack coordinates (matching falls back to donor-reported distance).
- Rate limits are per process; with several workers/replicas the effective limit multiplies (Redis in Phase 6).
- Email delivery needs SMTP settings; without them links go to the console/file mailer.
- Frontend still shows hard-coded figures and org names (Phase 3).
- Not yet exercised against a live PostgreSQL instance (Phase 11 compose will do this).

## Owner decisions (2026-12-14)
- Lifecycle: **rename via migration** (collected→picked_up, completed→delivered, add matched/rejected), old names kept as API aliases.
- Images: **S3-compatible** storage (MinIO locally, S3/R2 in production).
- Email: no provider chosen → console/file mailer in dev; SMTP adapter left configurable.
- AI assistant LLM: none chosen → rule-based structuring only; LLM adapter stays disabled until a provider is approved.
- Pace: commit each phase, continue phase by phase.

## Next steps
1. Phase 3: sign-in / register / verify / reset screens, protected role-based navigation,
   design system + redesign, remove hard-coded names and fake metrics, real dashboard data,
   loading/empty/error states.
