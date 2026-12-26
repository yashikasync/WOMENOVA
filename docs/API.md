# API v1

Routes are relative to `/api/v1`. POST requests accept JSON, except photo uploads. Validation and transition failures return an `error` string and an HTTP status. Invalid forms also return `fields`, the names to correct. Common statuses include 400 for invalid inputs, 401 for missing sessions, 403 for denied operations, 404 for unowned or missing entities, 409 for transition conflicts, 413 for files over 1 MB, 415 for unsupported request content, and 429 for request limits.

| Area | Routes |
| --- | --- |
| Service | GET /health, which also says whether a Gemini key is set |
| Accounts | POST /auth/register, /auth/register/resend, /auth/register/verify, /auth/login, /auth/forgot, /auth/forgot/verify, /auth/reset, /auth/logout, /auth/recovery-key, /auth/recover; GET /auth/me; POST /profile, /profile/language, /profile/availability (member), /profile/addresses (buyer) |
| Marketplace | GET /catalog, /discovery (buyer); POST /catalog/products, /catalog/images (leader, one JPEG, PNG or WebP as the request body); GET /images/:id |
| Groups | POST /groups/profile, /groups/new-code, /groups/apply, /groups/applications/:id, /groups/members/:id, /groups/members/:id/remove, /groups/leave; GET /groups/:id/profile |
| Workspace | GET /workspace, where each group also has `cover` (photo of its first published product), `members` and `completed`; POST /notifications/read |
| Orders | POST /orders; GET /orders/:id; POST /orders/:id/action, /orders/:id/estimate (price only), /orders/:id/simulate (What-If). The last two save nothing. |
| Inventory | POST /inventory/materials, /inventory/movement |
| Payments | POST /orders/:id/checkout, /orders/:id/verify, /orders/:id/payment-failed, /orders/:id/reconcile, /orders/:id/refunds/process |
| Gateway | POST /webhooks/razorpay with a raw signed payload and gateway event ID |
| AI | POST /assistant with a query, language and optional order ID; POST /brief with a topic, language and optional order ID. Both return `source`: `gemini` or `rules`. GET /ai/status makes one small Gemini request for a signed-in person and returns `configured`, `connected`, `model`, `reason`, `ms` and `checkedAt`. |

**Accounts.** `/auth/login` and `/auth/forgot` take `login`, an email address or an Indian mobile number. `/auth/register` and `/auth/forgot` email a 6-digit code and return `request`, which the same browser sends back with the `code` to the matching `verify` route. The account, and a leader's group, are created only by `/auth/register/verify`. `/auth/forgot/verify` returns a `ticket` for `/auth/reset`, which sets the new password, ends every other session and any recovery key, and signs this browser in. `/auth/forgot` answers the same for unknown accounts. A code works once, for 10 minutes and 5 tries. A new one can be asked for after 60 seconds, 5 times an hour.

Machine-readable request schemas reside in `apps/api/contracts.ts`, `apps/api/payments.ts`, `apps/api/ai/orchestrator.ts` and the route declarations in `apps/api/main.ts`. Money uses integer INR paise. Delivery dates use local YYYY-MM-DD dates, while event timestamps are UTC ISO strings displayed for Asia/Kolkata. The order action endpoint validates a discriminated union and uses the role from the session. Supplying a role, group or amount never grants authority.
