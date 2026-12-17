# API v1

Routes are relative to `/api/v1`. POST requests accept JSON. Validation and transition failures return an `error` string and an HTTP status. Common statuses include 400 for invalid inputs, 401 for missing sessions, 403 for denied operations, 404 for unowned or missing entities, 409 for transition conflicts, 415 for unsupported request content, and 429 for request limits.

| Area | Routes |
| --- | --- |
| Service | GET /health |
| Accounts | POST /auth/register, /auth/login, /auth/logout, /auth/recovery-key, /auth/recover; GET /auth/me; POST /profile, /profile/language |
| Marketplace | GET /catalog, /discovery (buyer); POST /catalog/products (leader) |
| Groups | POST /groups/profile, /groups/new-code, /groups/apply, /groups/applications/:id, /groups/members/:id, /groups/leave |
| Workspace | GET /workspace; POST /notifications/read |
| Orders | POST /orders; GET /orders/:id; POST /orders/:id/action, /orders/:id/estimate |
| Inventory | POST /inventory/materials, /inventory/movement |
| Payments | POST /orders/:id/checkout, /orders/:id/verify, /orders/:id/reconcile, /orders/:id/refunds/process |
| Gateway | POST /webhooks/razorpay with a raw signed payload and gateway event ID |
| Agent | POST /assistant with a signed-in session, query, language and optional authorized order ID |

Machine-readable request schemas reside in `apps/api/contracts.ts`, `apps/api/payments.ts`, `apps/api/assistant.ts` and the route declarations in `apps/api/main.ts`. Money uses integer INR paise. Delivery dates use local YYYY-MM-DD dates, while event timestamps are UTC ISO strings displayed for Asia/Kolkata. The order action endpoint validates a discriminated union and uses the role from the session. Supplying a role, group or amount never grants authority.
