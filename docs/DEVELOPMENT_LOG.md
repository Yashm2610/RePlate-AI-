# RePlate-AI — Development Log

Living record of completed work, decisions, open issues and next steps.
Resume work from **"Next steps"** at the bottom.

---

## Status snapshot (2026-12-14)

| Area | State |
|---|---|
| Backend tests | 74 passing (`cd backend && pytest`) |
| Frontend type check | passing (`npx tsc -b`) |
| Uncommitted work | Phase 1 below (not yet committed to git) |

---

## Completed

### Phase 0 — Audit (done)
Full repository audit. Key findings: no auth, SQLite on ephemeral disk, timezone bug,
open status PATCH, accept race, hard-coded NGO-102, fabricated impact numbers,
per-NGO distance not computed, no tests, Gemini key documented but unused.

### Phase 1 — Backend foundation (done, verified, uncommitted)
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

---

## Phased plan for the master brief

Ordered by value and dependency. Each phase ends with tests + log update + commit.

| # | Phase | Scope | Needs from owner |
|---|---|---|---|
| 1 | Backend foundation | ✅ done | — |
| 2 | Auth completion | refresh tokens + logout (token revocation), email verification, password reset (token table), rate-limit login | Email provider choice (SMTP creds) — dev uses console mailer |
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
- Login not rate limited yet (Phase 2).
- Frontend still shows hard-coded figures and org names (Phase 3).
- Not yet exercised against a live PostgreSQL instance (Phase 11 compose will do this).

## Owner decisions (2026-12-14)
- Lifecycle: **rename via migration** (collected→picked_up, completed→delivered, add matched/rejected), old names kept as API aliases.
- Images: **S3-compatible** storage (MinIO locally, S3/R2 in production).
- Email: no provider chosen → console/file mailer in dev; SMTP adapter left configurable.
- AI assistant LLM: none chosen → rule-based structuring only; LLM adapter stays disabled until a provider is approved.
- Pace: commit each phase, continue phase by phase.

## Next steps
1. Phase 2 (auth completion): refresh tokens + logout/revocation, email verification, password reset, login rate limiting.
