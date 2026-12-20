# Kubernetes manifests (optional)

Plain manifests for a production-style deployment. PostgreSQL, Redis and object storage are
expected to be **managed services** (their URLs go in the secret); nothing here exposes a database.

1. Build and push `backend/` → `replate-api` and the root `Dockerfile` → `replate-web`
   (`--build-arg VITE_API_URL=https://api.<domain>/api`); replace `ghcr.io/OWNER/...:TAG`.
2. Edit hostnames in `01-config.yaml` and `50-ingress.yaml`.
3. `kubectl apply -f 00-namespace.yaml -f 01-config.yaml`
4. Create `replate-secrets` from the keys in `02-secret.example.yaml` (never commit values).
5. `kubectl apply -f 10-migrate-job.yaml` and wait for it to complete (runs `alembic upgrade head`).
6. `kubectl apply -f 20-api.yaml -f 30-worker.yaml -f 40-web.yaml -f 50-ingress.yaml`

Notes: API pods run non-root with a read-only root filesystem; beat is a single Recreate
deployment so two schedulers never overlap; the ingress keeps WebSocket connections open for 1 h.
