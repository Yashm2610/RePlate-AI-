# n8n integration

RePlate pushes donation events to n8n (or any HTTPS endpoint) as **signed webhooks**.
n8n is a consumer: if it is down, deliveries are retried with backoff and donations are unaffected.

## Configure RePlate (worker environment)

| Variable | Example | Notes |
|---|---|---|
| `WEBHOOK_URLS` | `https://n8n.example.org/webhook/replate-events` | comma-separated; https required in production |
| `WEBHOOK_SECRET` | 32+ random characters | shared with n8n, never committed |
| `WEBHOOK_TOPICS` | `donation.changed` | default; `notification.created` contains user ids and message text, opt in deliberately |
| `WEBHOOK_MAX_ATTEMPTS` | `8` | backoff 30 s, 60 s, 120 s … capped at 1 h |

Deliveries are sent by the Celery task `replate.webhooks` (every 15 s). Admins can inspect them at
`GET /api/admin/webhooks/deliveries?status=pending|sent|failed`.

## Request format

```
POST <url>
Content-Type: application/json
X-RePlate-Event-Id: 1234            # dedupe on this: delivery is at-least-once
X-RePlate-Event: donation.changed
X-RePlate-Signature: t=1766224000,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>

{"created_at":"…Z","data":{"change":"status","donation_id":"DON-…","donor_id":"USR-…","from_status":"available","status":"accepted"},"id":1234,"topic":"donation.changed"}
```

Reject requests whose signature does not match (constant-time compare) or whose `t` is more than
5 minutes old. Respond 2xx once accepted; anything else is retried.

## Import the workflow

`replate-donation-events.json`: Webhook (raw body) → **Verify signature** (Code) → valid? →
200 + "Your automation here" (replace with Slack, email, Sheets…) / 401.

1. n8n environment: `REPLATE_WEBHOOK_SECRET=<same secret>`, `NODE_FUNCTION_ALLOW_BUILTIN=crypto`,
   `N8N_BLOCK_ENV_ACCESS_IN_NODE=false`.
2. Import: n8n UI → *Import from file*, or `n8n import:workflow --input=replate-donation-events.json`.
3. Publish/activate it; the production URL is `<n8n>/webhook/replate-events`.

Verified against n8n (latest image, 2026-12-20): real RePlate deliveries → 200, forged/wrong-secret
signatures → 401.
