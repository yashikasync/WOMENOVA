# Implementation and acceptance status

The desktop and mobile views run as one browser site. The user’s final scope takes precedence over the native/PWA language in the attached specifications. The source repository, database initialization, demo fixtures, and Render deployment Blueprint are in place. External hosting, gateway and model validation require authorized accounts.

## Features

| ID | Status | Evidence or remaining work |
| --- | --- | --- |
| F01 | Implemented, local verification | Registration, session login, expiry, role access, logout and recovery keys. Email reset delivery is outside the current implementation. |
| F02 | Implemented, local verification | Three seeded groups and tenant-scoped routes. The integration test denies access to an unrelated group. |
| F03 | Implemented | Leader registration, demo declaration, duplicate hints, join code rotation and group configuration. |
| F04 | Implemented | Member profiles, skills verification, scheduling preferences, capacity, and audited exit safeguards. |
| F05 | Implemented, local verification | Independent application, open-group filters, join codes, withdraw and atomic approval. Integration suite covers duplicates and multi-group exclusion. |
| F06 | Implemented, browser verification | Listings, descriptions, category/location/price filters and public group profiles. Image picker offers bundled illustrative photos. |
| F07 | Implemented with provider pending | Catalog-grounded assistant matching with deterministic fallback. A test with a real Gemini credential remains outstanding. |
| F08 | Implemented, local verification | Persistent request, scoped inbox, versioned quotes, revision and fresh acceptance. |
| F09 | Implemented, local verification | Buyer-safe tracking, delivery confirmation and receipts. External courier records are fictional in the demo. |
| F10 | Implemented, local verification | Order state gates, planner, batches, incidents and persisted in-app notifications. |
| F11 | Implemented | Dashboard derives verified availability, active orders, stock, resources and group capital from the database. |
| F12 | Implemented with limitations | Preliminary and consented capacity planning, rolling forecast, quote holds and replenishment estimates. Equipment is modeled by required availability rather than machine-hour calendars. |
| F13 | Implemented | Deterministic skill checks, calendar capacity, and paid-opportunity ordering. Gemini explanations need provider testing. |
| F14 | Implemented, local verification | Expiring work invitations, decline/counteroffer, quote locking and consent-gated task activation. |
| F15 | Implemented with limitations | Task progress, blocker alerts and on-read rolling risk. A separate scheduled monitoring job and corrective replanning during active production remain outstanding. |
| F16 | Implemented with limitations | BOM, stock, confirmed procurement, linked receipt, quote reservations, issued quantities and returns. Detailed lot and consumption accounting remain outstanding. |
| F17 | Implemented, local verification | Read-only changes to order size, worker availability, cost and delay. Uses deterministic planner and price inputs. |
| F18 | Implemented with provider pending | Role-scoped Gemini function calls with deterministic fallback. Provider execution and deeper corrective planning remain outstanding. |
| F19 | Implemented, local verification | Unique batches, stage/worker provenance, inspections and exact consolidation. Physical handoff stays outside the portal. |
| F20 | Implemented, local verification | Human checklist and delegated review, accept/rework/reject, reinspection and full-payment dispatch gate. Complex replacement planning after final-stage rejection remains limited. |
| F21 | Implemented with limitations | Sample size, first-pass acceptance, rework/defects, rule-based process suggestions and Gemini quality tool. Richer performance trends, correction workflows and provider testing remain. |
| F22 | Implemented, local verification | Integer-paise cost breakdown, target and break-even, fee arithmetic and below-cost quote block. |
| F23 | Implemented with limitations | Exact raw advance, funding gap, balance deductions and full-prepay fallback. Multi-order treasury holds and actual bank availability are not modeled. |
| F24 | Implemented with provider pending | Full or advance/balance, same reconciliation totals, duplicate protection, refund consent and gateway adapters. Simulated flow tested. Real Razorpay Test Mode and end-to-end webhook verification require test credentials. Route is simulated. |
| F25 | Implemented with limitations | Support task references, agreed rates, verification and no repeated source. Full audited contribution revision remains outstanding. |
| F26 | Implemented, local verification | Versioned proposals, scoped review, disputes, majority of eligible voters including leader and member, and idempotent simulated payout. |
| F27 | Implemented | Each member reads and can hear their own verified, pending and paid earnings and contribution maths. |
| F28 | Implemented | Transactional append-only application audit, leader tenant view and aggregated internal report. |
| F29 | Partial | Persistent Hindi/English switch and critical member labels. Remaining copy and validation messages need complete Hindi coverage and review. |
| F30 | Implemented with limits | Browser speech recognition and read-aloud, typed fallback, and explicit progress confirmation. Physical microphone coverage and Gemini-backed voice verification remain outstanding. |
| F31 | Partial | Account-scoped progress and support contribution drafts can be sent after reconnect. Progress retains version and retry key. Support uses a unique reference. Browser storage clears on logout. Offline page reload remains outstanding. |

## Acceptance evidence

- `npm run typecheck` and `npm run build` check TypeScript and compile the web bundle.
- `tests/app.test.ts` exercises the money examples, isolation, membership approval, 500-unit advancement-to-payout, replay protection, physical rework, dispatch gates, full prepayment and an agreed test refund.
- `e2e/workspace.spec.ts` covers Chrome and Edge on Windows with 360, 390, 768, 1024 and 1440 CSS-pixel widths. It includes cross-session request and approval paths. All four browser cases passed, including persisted order requests and member approvals between separate browser sessions.
- External HTTPS/public incognito verification, physical phone/Android browser testing, live Gemini tool invocation and Razorpay Test Mode are pending. The local prototype uses the rules-based assistant and visibly simulated test payments.
