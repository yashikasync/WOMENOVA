# WOMENOVA — Codex Master Implementation Prompt

You are the senior full-stack product engineer, architect, UX designer and QA engineer responsible for implementing WOMENOVA, a functional hackathon prototype for Tech4Bharat 2026 (Theme 8, Problem 8.1, Agentic AI). Work in the currently opened repository. Build the software, not merely a plan, static mockup, or explanation. The complete product specification is embedded below; it is the authoritative scope. Follow it even when old repo files or mockups conflict. The separate Womenova_Final_PRD.md, if provided, is the same specification.

## A. Your execution contract

1. Inspect the current directory, git status, existing code, package manager and environment. Preserve unrelated user work and existing valid code. Do not delete or overwrite unrelated files, run destructive DB resets against external databases, push to an unrelated remote, or perform unauthorized external actions. The requested public demo deployment is authorized in scope, using user-approved hosting accounts and credentials; never create paid resources without approval. If empty, bootstrap a maintainable TypeScript monorepo. Create an implementation plan and a feature/test matrix in docs/ and then actually start implementation in this task. Do not stop after scaffolding or ask the user to repeat decisions already specified.
2. Implement in small runnable vertical slices. After each phase, run lint/typecheck/tests/build for affected packages, resolve errors, update docs/IMPLEMENTATION_STATUS.md with each F01–F31 status (implemented/tested, partial, blocked, not started), evidence paths/commands and known limitations. Do not mark a page complete if its buttons are inert or data is fake. Do not fabricate test results. Keep the application runnable across phases. If context/time is limited, finish a working slice and leave exact next actions in the status file; resume from it on the next request.
3. Use current official documentation for framework versions, Gemini structured tool calling, Razorpay Checkout/webhook/Route APIs, and browser/PWA compatibility. Select compatible stable packages and lock versions. Avoid guessed APIs. Prefer straightforward deterministic logic over unnecessary infrastructure. Use actual provider integrations where keys are available; clearly marked adapters when not. Never invent secrets, ask for live keys, enable real payments or transmit real funds. Add .env.example, a safe local setup and explicit TEST/DEMO status. Keep credentials server-side and out of git/logs. Run all tests on isolated databases/test environments.
4. Treat the explicit decisions as non-negotiable: THREE roles and dashboards, no admin screen; one SHG per order; lavender/plum/indigo design; human QC; online Razorpay only; two methods (full prepaid OR exact raw material cost advance and remainder before dispatch); buyer fee 2%, seller commission 3% on same base order value; no fee deduction from raw advance; fees recognized on successful completion; group approves every payout; Hindi and English read/hear own records. No legacy 8%, seller-only 5%, 30/50% fixed advance, COD, postpaid, computer vision QC or cross-SHG collaboration. Do not invent additional product roles or change rates. Do not introduce paid subscriptions.
5. Implementation language: English identifiers/code/comments, professional concise English and human-reviewed Hindi user interface. Use INR, rupee formatting, Indian dates/timezone. Product content is not to be written in Hinglish unless a localized string calls for it. All seed names, groups, statistics and transactions fictional and visibly labeled in demo. No claims of government verification, field research, live payout or measured impact.

## B. Build architecture and files

Suggested workspace (adapt existing repo without destructive migration):

```text
womenova/
  apps/web/                  # React/Vite/TS, Tailwind, accessible components, PWA
  apps/api/                  # Express/TS, Prisma, auth, domain services, integrations
  packages/shared/           # Zod contracts, enums, money and shared types
  docs/                      # PRD, architecture, implementation status, test/demo guides
  .env.example
  package.json
  README.md
```

Use PostgreSQL/Prisma (local Docker or Neon via user-provided DATABASE_URL). Separate API routes, authorization middleware, repositories and pure domain services. Implement services for price, inventory, feasibility, allocation, progress, QC, contribution, payout and settlement. Add migrations and reproducible seed with 3 isolated fictional groups. Use typed validation, DB transactions, unique constraints, safe currency serialization (integer paise), and idempotency. Use appropriate indexes. Add accessible form states, error handling, server-derived query invalidation/refetch after mutations, responsive components, notifications and real auth. Prefer TanStack Query or equivalent for server state. Do not persist secrets in client state. No unauthorized data from public endpoints or AI.

Suggested env names (adapt to real integration without exposing secrets): DATABASE_URL, SESSION_SECRET, GEMINI_API_KEY, GEMINI_MODEL, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, RAZORPAY_MODE=test, PAYMENT_ADAPTER=razorpay_test or mock, ROUTE_ADAPTER=mock or razorpay_test, DEMO_MODE, CLIENT_ORIGIN, API_BASE_URL, optional Cloudinary credentials. Public Vite config can contain API origin/public payment key only, never private keys. Validate env at startup; fail safe outside demo. Use a server-side allowlist of test credentials/mode and never enable live mode in this build. Use provider docs for exact signature and status checks. For missing API keys, allow isolated, explicitly labeled local mock, never a fake success in an otherwise real flow.

## C. Product design instructions

Create a polished, original Womenova design system. Colors #19152F, #39245C, #7952B3, #C9B5F5, #F4EFFF, #FCFBFF. No green brand. Premium typography Plus Jakarta Sans/Inter, Hindi Noto Sans Devanagari. Desktop buyer marketplace with good images, leader sidebar with clear sections, member mobile layout with big controls and bottom navigation. Accessible contrast/focus/labels, readable headings, subtle motion, responsive layout, authentic artisan imagery with permission or local illustrative assets. Do not use random external image URLs that break offline. Include loading, empty, error, success, permission, offline/pending states. Do not use decorative elements as fake buttons. Every primary action must work or be clearly disabled with reason. Include installable PWA manifest/service worker and mobile installation instructions. Website and phone must use same API/database; demonstrate cross-role updates with separate browser sessions. No fourth dashboard.

Implement the mandatory responsive and public deployment requirements in PRD section 10.1. Test at 360, 390, 768, 1024 and 1440 px; all core features work on mobile and desktop, no page overflow. Judges must be able to open the public HTTPS URL without installation or a developer account. Provide buyer, leader, approved member and unaffiliated member demo credentials.

## D. Build phases (execute, not just describe)

**Phase 1 — Foundation:** Bootstrap apps/shared packages, UI tokens and layouts, public landing/research page, actual authentication/role routing, leader group creation, independent member registration without SHG ID, open-SHG discovery and applications, join-code path, leader approval/decline and skills, buyer account, catalog setup and seeded independent groups. Write tenant authorization tests first. Confirm API/web run with documented commands.

**Phase 2 — Commerce:** Implement public listings/search/category/SHG profiles, buyer request form, order list and leader request inbox, in-app notifications, quote versions and review. Ensure no checkout before accepted valid quote. Use a minimal seeded planning/quote workflow only until phase 3 replaces it with actual confirmed planning. Do not present an unconfirmed date as guaranteed.

**Phase 3 — Core intelligence:** Build BOM/inventory ledger, Digital Twin derived from DB, Promise Engine with stage calendars/capacity holds, pricing and working-capital calculations, allocation recommendation, invitation accept/decline/counteroffer, replan, approved assignments and quote. Unit-test zero capacity, stock shortages, double holds, no consent, below-cost quotation, money math. Connect agent tools to real scoped data, not hardcoded answers.

**Phase 4 — Production:** Activate tasks only after confirmed payment/funding (initial isolated demo adapter allowed). Member progress/blockers, leader progress board, rolling risk, what-if simulator, batch traceability, human QC/rework and collection. Buyer-safe tracking. Dispatch cannot bypass QC, quantity or payment gates. Add basic exception handling.

**Phase 5 — Finance:** Implement Razorpay test order creation/Checkout/server verification/raw-body webhooks/reconciliation/refunds with idempotency. Full prepaid or exactly raw materials advance, then remainder. Fee snapshot: buyer 2%, SHG 3%. Simulated Route settlement ledger and secure aggregate internal revenue command; add Route test integration if account supports it, no live transfers. Implement contributions, invisible labour, earnings, group review/votes, disputes and simulated payouts. Use explicit pending/earned/paid/fee-reserve states. Verify the ₹50,000 example and refunds. Ensure no app-level admin UI.

**Phase 6 — Agentic AI & accessibility:** Gemini tool orchestration for buyer discovery, leader order analysis and risk/remedy planning, record-based QC insights, member voice/text assistant. No model-generated arithmetic or unauthorized writes. Hindi/English localization and speech permission/fallbacks, confirmation before writes, PWA install/offline drafts/idempotent synchronization. Make relevant features work on mobile. Label provider mocks and test real integrations when available.

**Phase 7 — QA/demo:** Run full suite, fix critical errors, browser tests for desktop and mobile (e.g. Playwright), check layout/keyboard accessibility, inspect cross-tenant attempts, forged payment webhooks and state transitions. Seed reproducible 500-bag storyline. Produce docs/DEMO_SCRIPT.md, docs/ARCHITECTURE.md, docs/API.md, docs/IMPLEMENTATION_STATUS.md, docs/SECURITY_AND_LIVE_LAUNCH.md. Document environment, migration/seed, separate demo accounts, reset in isolated demo only, exact start/build/test commands, PWA install, Razorpay test keys/webhook setup and Gemini configuration. Deploy publicly over HTTPS using authorized hosting accounts (e.g. Vercel/Render/Neon). Provide a verified shareable URL, judge demo logins and external smoke-test results. If credentials or access are missing, report the exact blocker and steps; do not fabricate deployment success.

## E. Testing and definition of done

Use Vitest/Jest or compatible runner for domain logic and integration tests; Playwright or equivalent for user journeys. Include at minimum:

- Buyer, leader and member cannot read another tenant/private account or elevate role. Member registers without a group or code, browses and applies to open SHGs, sees pending/declined/approved status; leader approval unlocks only authorized group workspace. Join approval and work consent enforced. Declined/counteroffered invitations and stale holds handled.
- Real persisted request → planning → quote → payment → production → QC → balance → dispatch → delivery → group approval → simulated payout. Use full-prepaid and partial cases. Cross-session reload shows persisted state, not local-only mocks.
- P ₹50,000, raw ₹20,000, C ₹40,000: buyer fee ₹1,000, seller commission ₹1,500, buyer total ₹51,000, SHG proceeds ₹48,500, platform gross ₹2,500, surplus ₹8,500. Partial: ₹20,000 and ₹31,000; first all to SHG; final ₹28,500 SHG/₹2,500 fee reserve. Full and partial reconcile; fee reserve is not revenue until completion. Refund reversals reconcile. Seller margin formula uses 3% only. Test rounding, zero material, insufficient funds and mismatched amounts. No floating-point money.
- Forged/mismatched/repeated webhooks, duplicate installment, payment retry, stale quote, interrupted checkout, full/partial refund, invalid dispatch all safe. Real test mode only with configured keys; no actual payouts. No trust in frontend callback.
- Stage quantities and batch QC reconcile; rework requires reinspection; buyer cannot see member wages. Payout needs group approval and unresolved disputes block. No AI wage penalties. Duplicate payout rejected.
- AI actual tool outputs grounded, tenant-scope check on every tool, fallback clearly labeled, prompt injection not executed, What-If does not mutate. Hindi/English, voice confirmation and text alternative. Offline drafts survive refresh and sync once; logout clears private cache. No voice/AI/payment offline claim.

Verify public HTTPS deployment from an incognito/external browser and across screen sizes, with persisted cross-device records. Report URL and judge credentials only when verified.

When reporting back, include actual files changed, actual commands and results, demo account instructions, exact missing keys/dependencies, and F01–F31 status. If anything incomplete, explicitly say so. Continue implementation rather than returning a generic design proposal. Do not claim production readiness; actual legal/KYC, Route eligibility, settlement terms, taxes, security review and pilot validation are separate.

## F. Authoritative PRD (embedded in full)

The following document is the full product specification. Treat its approved decisions and business rules as binding. Where it labels an implementation default or open production decision, implement the stated safe prototype default and document it rather than presenting it as final production policy.

# WOMENOVA — Final Product Requirements Document

**AI-Powered SHG Commerce & Operations Platform**  
Tech4Bharat 2026 — JanAI Mass Entrepreneurship Challenge | Theme 8: Youth & Women Empowerment | Problem 8.1 — Agentic AI  
Version 2.1 | 16 December 2026 | Product scope approved in discussion; implementation defaults identified below.

> AI recommends. Members consent. Leaders approve. The system verifies. The group benefits.

## 1. Product vision and problem

Womenova connects a lightweight bulk-order marketplace to an intelligent operating system for women-led Self-Help Groups (SHGs). It does not merely generate orders: it helps groups decide which orders they can fulfill, quote profitable prices, coordinate home-based production, inspect batches, and distribute earnings transparently. Each member can see or hear her own records; the group must approve every payout.

The submitted proposal identifies chaotic splitting of bulk orders among 10–15 members, verbal/notebook coordination, late quality checks, missed deadlines, unfair compensation, and failure to account for material, labour and margins. The problem statement mentions 30–40% underpricing; this is a challenge-provided estimate, not an independently verified statistic. Do not present it as a measured Womenova outcome. The project is in the Agentic AI category; genuine operational planning and monitoring, rather than a decorative chatbot, are central.

Target users: SHG leaders, SHG members (including home-based workers and women with limited literacy), individual buyers and businesses/institutions placing bulk orders. SHG federations, NGOs, livelihood missions, suppliers and couriers are potential stakeholders, not confirmed partners.

Success means: feasible commitments; fewer late or rejected orders; transparent, fair compensation; viable group surplus; accessible Hindi/English interfaces; sustainable platform income. No primary interview results or validated competitor feature audit have been supplied. All demo identities and metrics must be labeled fictional. Do not claim exclusive novelty or actual impact without evidence.

## 2. Approved product decisions and scope

| Decision | Requirement |
|---|---|
| User-facing roles | Buyer, SHG Leader, SHG Member only; no admin dashboard or admin registration |
| Platform | Responsive website and installable mobile PWA, same backend and records; dedicated native APK is not assumed required |
| Tenant model | Multiple independent SHGs; exactly one SHG per order; no collaborative fulfillment across groups |
| Theme | Lavender, deep plum, midnight indigo, off-white; no green brand theme |
| Commerce | Lightweight bulk marketplace, manual and AI discovery, request-to-quote before payment; no cart/wishlist/multi-SHG checkout |
| Quality | Human physical inspection; AI analyzes recorded defect/performance data; no image-based AI inspection |
| Payment provider | Razorpay, Test Mode for prototype; Route for planned marketplace transfers, simulated if unavailable |
| Payment options | Full prepaid or partial advance equal to approved raw material cost; remainder after production and quality inspection, before dispatch |
| Revenue | Buyer service fee 2% of base order value + SHG commission 3% of same base = 5% gross platform revenue on successful orders |
| Free access | No registration fee or subscription; core AI/operations accessible free to all roles |
| Settlement | Do not deduct commission from partial raw material advance; record fees transparently and reconcile on successful completion |
| Language/accessibility | Hindi and English UI, speech input and spoken responses, manual alternatives, basic offline drafts |
| Fulfillment | SHG leader procures materials, consolidates goods and arranges external courier; manual tracking for prototype |
| Payout | Contribution-based, group-approved; simulated bank transfers for prototype |

This document supersedes earlier draft requirements, notably admin screens, vision QC, payment-first ordering, 8% or seller-only commission, COD, postpaid and fixed advance splits. Technical choices below are implementation defaults unless explicitly approved in the discussion.

## 3. Roles, authorization and onboarding

### 3.1 Shared entry and public website

Public landing page: brand, problem/value proposition, how it works, marketplace, public SHG profiles, Research & Innovation, impact/pilot plan, help and sign-in. Role selection shows exactly three choices. Existing users authenticate and are routed by server-authorized role, not by a client dropdown. Public visitors may browse; orders and private records require authentication. Account recovery, expiry and logout. Use email/password for reliable prototype login, phone contact and optional OTP adapter; never imply a demo OTP proves identity.

### 3.2 Buyer

Register with name, email, phone, password, individual/business type, optional organization. Collect delivery address when ordering. Buyer can browse public listings and view or change only their own requests, quotes, payment receipts and tracking. No access to individual workers, rates, private capacity records or payouts.

### 3.3 SHG leader

Register name, contact, language, SHG name, location, declared member count, categories, facilities, optional existing group ID/affiliation and self-declaration. Generate unique internal group ID and revocable join code. Flag likely duplicate groups based on normalized identifiers/name/location/contact without automatically rejecting legitimate groups. Prototype uses self-declared/demo group activation; no government registration or admin approval screen. Clearly show demo/unverified status. Internal secure maintenance scripts may manage test records; no fourth user portal. Official verification, authority to act and linked bank-account/KYC checks are real-launch prerequisites, not simulated legal recognition. Never request real bank documents for the demo.

Leader access is limited to authorized workspace. Initial setup includes product catalog, skills, availability, rates, equipment, inventory, bills of materials (BOM), stage dependencies, existing commitments and available working capital. Maintain member invitations and joining requests; approve membership and verify capacity estimates.

### 3.4 SHG member

Register name, contact, language, skills (multi-select), experience, preferred working days/hours, optional capacity estimate, location. Join an existing SHG using join code or discover SHGs accepting applications and submit request. An applicant does not need to belong to any SHG at registration or login. Do not require a joining code or SHG ID to create a member-role account. After registration, show a restricted member onboarding/home view with profile and skill editing, Discover SHGs, Join with Code, My Applications, notifications and help. Discover lists groups accepting applicants and public-safe details (location, product categories, required skills, group description); allow location/category/skill filters. An applicant selects a group and submits a request with their profile and optional message. Save request status and notify that group's leader. Leader reviews applicant skills, availability and message and approves or declines; optional reason is visible to applicant. Applicant can withdraw a pending request or apply to another open group. Prevent duplicate pending requests to the same group. Approval atomically creates active membership; only then unlock group-specific tasks, earnings, invitations and other authorized records. A pending or declined applicant cannot access private group data, receive production assignments or earn through that group. If using the one-active-membership prototype default, prevent simultaneous approvals from creating two active memberships and close other pending applications with a clear status. Existing members can use the join code path, which still requires leader approval. No automatic employment guarantee; membership is distinct from accepting a work invitation. Member can update skills and availability; leader verifies task-specific capacity. Proposed MVP default: one active membership per member; a member can leave/change through an audited workflow, not while silently abandoning commitments. Store skills once, not on each login.

Member sees own work invitations, accepted tasks, availability, progress, blockers, contribution records, earnings, payout review and permitted group voting. Declining work or approved absence must not cause automatic penalties. Leader can delegate QC to an authorized existing member; this is a permission within the three roles, not a new dashboard.

### 3.5 Isolation

Authorize all private reads/writes, AI tool calls and exports server-side by actor, role, tenant membership and entity ownership. Derive tenant context from authorization, not unchecked request parameters. Group A cannot read Group B even with guessed IDs. Buyer can see only public SHG data and own order. Members see personal records, not other members' private earnings; group voting exposes only necessary approved aggregate/proposal information. Store audit events for consequential actions.

## 4. Design system and information architecture

Design an original, polished, high-contrast, contemporary product, not a generic government portal or template. Same brand across devices; buyer premium marketplace, leader dense but readable operations workspace, member simple mobile-first UI.

| Token | Hex / guidance |
|---|---|
| Midnight indigo | #19152F (main text / dark accents) |
| Deep plum | #39245C (primary CTA / sidebar) |
| Purple | #7952B3 (secondary / AI accents) |
| Lavender | #C9B5F5 (decorative accents) |
| Light lavender | #F4EFFF (surface) |
| Near white | #FCFBFF (base) |
| Typography | Plus Jakarta Sans or Inter; Noto Sans Devanagari for Hindi |

Use responsive grids, consistent spacing, restrained shadows, tasteful illustrations, real or licensed artisan imagery, accessible labels, clear state feedback, skeleton/empty/error states and reduced-motion support. Use neutral semantic colors with text/icon status (green may be used only for semantic success, not branding). Meet WCAG AA contrast targets; minimum 44px touch targets on key mobile controls; keyboard navigation, focus indication and screen-reader labels. Do not cram all features into one page. Mobile member: bottom nav Home/Work/Earnings/Profile, always accessible language switch and microphone. Avoid public ranking of members.

**Buyer screens:** Home, categories/search/filter, AI Discovery, product/SHG detail, bulk request form, requests/quotations, checkout, receipts, my orders/tracking, support/refund request, profile/address.

**Leader screens:** Overview, group profile/join code, members & requests, skills/availability, products & BOM, inventory, Digital Twin, incoming orders/quotes, AI planner, production/batches, human QC & performance, costing/financials, contributions, payout review, Trust Ledger, AI Operations Agent, What-If, notifications, settings. Dashboard KPIs from records, not hardcoded.

**Member screens:** Before joining: onboarding home, Discover SHGs, public group detail, Join with Code, My Applications and profile. After approval: Home, invitations, tasks, progress update, blocker reporting, availability/skills, group membership, contributions, earnings/history, payout review/dispute/vote, language and voice, notifications/profile. Keep work and money prominent.

## 5. Complete functional requirements — 31 consolidated features

P0 = core vertical slice; P1 = implement after core is stable. Both are in target prototype scope; do not pretend unfinished work is complete. These are features, not 31 disconnected services.

| ID | Feature | Priority | Expected working behavior |
|---|---|---|---|
| F01 | Role-based login/registration | P0 | Three entry roles, real sessions, secure routing, logout, validation |
| F02 | Multi-SHG management | P0 | Unique workspaces, tenant isolation, one SHG per order |
| F03 | Leader/SHG onboarding | P0 | Group details, unique ID/code, duplicate flag, demo self-declaration |
| F04 | Member onboarding/skills | P0 | Persistent skills, capacity, availability, approved membership |
| F05 | SHG discovery/join requests | P0 | Independent member registration without SHG ID; browse open groups, apply, track status; leader approves/declines; unlock workspace on approval |
| F06 | Buyer marketplace | P0 | Searchable listings, categories, indicative prices, SHG profiles |
| F07 | AI SHG Discovery | P1 | Natural-language requirements → grounded, explainable matching |
| F08 | Bulk request and quotation | P0 | Specs, quantity, date, counteroffer, versioned quote, buyer consent |
| F09 | Buyer order tracking | P0 | Production, QC, payment, dispatch and delivery status |
| F10 | Smart Bulk Order Manager | P0 | Order lifecycle, batches, stage tasks, exceptions, notifications |
| F11 | SHG Digital Twin | P0 | Current operational model derived from group records |
| F12 | Promise Engine | P0 | Preliminary/confirmed/rolling feasibility and bottlenecks |
| F13 | AI Fair Work Allocation | P0 | Explainable skill/capacity/fairness-based work recommendations |
| F14 | Work invitation/consent | P0 | Accept/decline/counteroffer, expiry, replan, leader approval |
| F15 | Production Guardian | P0 | Progress, blockers, capacity forecasting, alerts |
| F16 | Inventory and raw materials | P0 | BOM, stock, reservations, procurement, issue and consumption |
| F17 | What-If Simulator | P1 | Read-only scenario comparison and revised estimates |
| F18 | AI Operations Agent | P1 | Tool-using analysis, risk explanations, proposed corrective plans |
| F19 | Batch traceability/consolidation | P0 | Batch-stage-member history, inspected and collected quantities |
| F20 | Human-led quality control | P0 | Checklists, accept/rework/reject, reinspection, dispatch gate |
| F21 | AI performance/defect intelligence | P1 | Record-based metrics, recurring defects, training suggestions |
| F22 | Smart pricing/underpricing prevention | P0 | Full cost, commission, margin, minimum viable price, warnings |
| F23 | Working capital feasibility | P0 | Raw advance eligibility and funding gap, full prepaid fallback |
| F24 | Razorpay payments | P0 | Full prepaid/raw advance + balance, verified callbacks, refund records |
| F25 | Invisible Labour Tracker | P0 | Support task log, agreed rates, verification, no double-counting |
| F26 | Group-approved payouts | P0 | Versioned proposals, review, dispute, votes, simulated payment |
| F27 | Member earnings dashboard | P0 | Earned/paid/pending, calculation details, read/hear own record |
| F28 | Trust Ledger | P0 | Scoped append-only event trail and auditable corrections |
| F29 | Hindi/English localization | P1 | Working language switch on critical screens, persisted preference |
| F30 | Voice assistant | P1 | STT → grounded intent → confirm → action → TTS, text fallback |
| F31 | Basic offline support | P1 | Installable PWA, offline cached tasks/drafts, safe sync and conflicts |

### 5.1 Product catalog, Digital Twin and inventory (F06, F11, F16)

Leader lists products with name, category, photo, description, customization, dimensions/specifications, bulk minimum, indicative unit price, material quantities per unit, stage order/dependencies, equipment constraints, skill requirements and stage rates. Product photos are allowed for shopping; not AI QC. Digital Twin is a live database-derived operational model, not a 3D avatar. It contains verified skill/capacity, working calendars, existing commitments, inventory on hand/reserved, replenishment, resources, financial capacity, active orders and last-updated time. Missing inputs explicitly flagged; do not invent data.

Inventory: track unit, lot if needed, quantity on hand, reserved, available (= on hand − reserved), BOM requirement, shortage, procurement order/receipt, material issued to members and actual consumption/returns. Use consistent units, no negative stock or double reservation. Leader physically buys/distributes material. Womenova is not the supplier. Distinguish cost of materials used (pricing) from new material purchases (cash flow). Advance is based on approved total raw material cost for this order, including the value of allocated existing stock; disclose its composition and avoid billing the same material twice. Document quote terms if replacement cost differs from actual procurement. Do not count packaging twice if categorized as material.

### 5.2 Buyer discovery and bulk order (F06–F10)

Manual: browse categories/listings, filters (location/category/price), view SHG profile and product details, choose one seller. AI: extract product/quantity/customization/budget/date/location from free text, retrieve real published candidates, rank by relevant capabilities, indicative cost and available estimate; explain matching and uncertainties. No fictitious SHGs or binding promises. If no match, show alternatives or revised constraints. No cross-SHG splitting. Buyer chooses seller.

Request form: product, quantity, delivery date/address, customization, optional budget, notes/reference design. No payment yet. Leader receives scoped notification, can request changes/decline. Quote includes version, specification, base price, buyer fee, all-in payable, due date, payment options, validity/terms and expiry. Buyer can accept, reject or request revision. Revised quotes must be accepted afresh. One active accepted quote per order. Resource holds expire/release on decline, cancellation or nonpayment; confirm transactionally.

### 5.3 Promise Engine and consent-based allocation (F12–F14)

Run preliminary feasibility before invitations, confirmed after consent and before quote, and rolling forecast during production. Inputs: required stage quantities, dependencies, material BOM/available stock/confirmed replenishment, skill-specific rates, member days/hours, existing work, equipment, QC/rework buffer, packing, delivery and financial readiness. For simple stage capacity, required days = ceil(remaining units / net daily capacity); for multiple stages schedule dependencies, calendars and bottleneck capacity. Zero capacity means infeasible, not divide by zero. Return missing inputs, reasons, feasible date, shortage, alternate quantity/deadline, provisional/confirmed status. Hold resources transactionally, including capacity, to avoid double-booking. Expire quotes/invitations with configurable defaults.

Leader triggers planner via button or assistant prompt. Backend retrieves authorized data automatically. Deterministically filter eligible members and propose work respecting skills, stage dependencies, available hours, current commitments and production rate. Fairness prioritizes suitable members with fewer recent paid opportunities, subject to feasibility; explain factors, do not reward historical privilege or penalize approved absences. AI can explain trade-offs and alternatives, not bypass constraints.

Invitation: task, quantity/hours, dates, agreed rate and expected earnings, response deadline. Member accepts, declines or counteroffers smaller availability. Pending is not confirmed capacity. Replan using accepted commitments; if insufficient, invite replacements or revise order. Material changes to workload, rate or dates require renewed consent. Leader approves final allocation before final quote. Activate tasks only after required verified payment/funding gate. Never assign to a nonconsenting member.

### 5.4 Pricing, underpricing and cash flow (F22–F23)

Use deterministic backend money arithmetic, INR in integer paise, versioned inputs. Let C = raw materials + direct labour + approved support/invisible labour estimates + packaging + delivery + overhead/other costs + applicable seller-borne payment costs (no double-counts). Let P = base order value, excluding buyer fee and any separately itemized pass-through taxes. Seller commission s = 0.03; buyer fee b = 0.02; target SHG margin m is a fraction of base selling price (leader/group configured; 15% illustrative).

- Minimum break-even price = ceil(C / (1 − s)).
- Recommended base price = ceil(C / (1 − s − m)), require s + m < 1.
- Seller commission = round(P × 0.03); buyer service fee = round(P × 0.02), each rounded in paise using documented half-up rule.
- Buyer total = P + buyer fee (+ separately applicable taxes if configured).
- SHG proceeds = P − seller commission; expected SHG surplus = proceeds − C.
- Platform gross revenue = buyer fee + seller commission = approximately 5% of P (rounding may affect paise).

Do not subtract buyer fee from SHG proceeds or include the total 5% in the seller margin formula. Show price per unit, all material and labour inputs, expected surplus, margin and platform fee breakdown; compare proposed quotation with break-even and target price. Below target triggers explainable warning; below break-even default requires revision, not silent approval. This blocking rule is an implementation safeguard, not a claim of legal price control. Leader decides final viable quotation. Model must not generate arithmetic; AI explains verified outputs. Actual costs and realized surplus updated from procurement/contribution records. Protect agreed compensation; no auto wage cuts to meet price.

Raw material advance A = approved raw material cost, not fixed 30/50%, not a generic funding-gap calculation. Full prepaid always possible after confirmed quote. Partial available only if A > 0 and A < buyer total, SHG can fund labour/other pre-dispatch costs and settlement timing supports production; also check cancellation/customization risk. If A = 0 or insufficient working capital, recommend full prepaid rather than zero-advance postpaid. Do not allow an unapproved extra advance beyond raw material cost. No direct procurement by platform. Funding assessment uses available unreserved cash plus confirmed accessible proceeds, actual purchase cash needs, other expenses due before balance, and documented contingency; test mode simulates availability, real capture does not guarantee bank settlement. If even full prepaid is insufficient, revise/decline. Record forecast and reasons.

### 5.5 Razorpay payments and platform economics (F24)

Exactly two methods: FULL_PREPAID and RAW_MATERIAL_ADVANCE. All online. Razorpay Standard Checkout Test Mode. No COD, fixed splits, zero-advance postpaid, EMI, credit or real money in prototype. Buyer sees all-in total and both payment amounts before consent. Full prepay = total; partial stage 1 = A exactly; stage 2 = total − A after all goods pass QC and are consolidated, before dispatch. Include buyer fee in final installment (or in full prepaid). No platform deduction from raw advance. SHG commission recovered from remaining seller proceeds; no separate SHG bill or manual payment. If final balance cannot cover platform deduction or cash-flow rules fail, do not offer partial.

**Approved revenue example** (excluding taxes/gateway charges): P ₹50,000; raw material ₹20,000; other costs ₹20,000; buyer fee ₹1,000; seller commission ₹1,500; buyer total ₹51,000; SHG proceeds ₹48,500; SHG surplus ₹8,500; platform gross revenue ₹2,500. Partial: first ₹20,000 all allocated to SHG; final ₹31,000 allocates ₹28,500 to SHG and ₹2,500 platform fee reserve. Full: ₹51,000 collected, ₹48,500 seller allocation, ₹2,500 fee reserve. Both reconcile to same totals. Example money is not actual transferred money. Revenue is recognized when order successfully completes, net of applicable refund adjustments; collection/fee reserve is not earned revenue. Gross revenue is not profit (AI, gateway, hosting, support, taxes etc.).

Second pricing example: if C ₹42,000, target margin 15%, seller rate 3%, recommended P ≈ ₹51,219.52 before buyer fee; exact paise rounding must reconcile. Illustrative earlier 5%-seller price must not be reused.

Payment integration: create gateway order on server for the exact amount/currency/quote version and installment. Client uses public key only; never card data or private key. Verify checkout signature server-side, verify capture/status and amount/currency with provider, verify webhook HMAC against raw body using distinct webhook secret. Idempotency by gateway event and payment ID, unique successful installment constraint, transactional state machine and reconciliation after interrupted return. Reject mismatches, forged callbacks, duplicate capture, stale quotes, cross-user attempts and overpayment; handle multiple failed attempts safely. Gateway auth, captured, settled, refunded and internal allocation are distinct. Never set paid just from browser success. Test actual Razorpay credentials when available; missing keys use explicit mock adapter with visible DEMO label, never silently switch live. Use approved test mode only.

Marketplace transfers: Razorpay Route planned for linked SHG accounts, transfer/reversal/settlement reconciliation. Prototype settlement ledger is simulated unless Route test access is configured. No platform wallet or claim of regulated escrow. Real deployment requires provider/merchant activation, linked account verification, permission for the settlement design, refund funding, applicable legal/tax review. Do not promise instant bank credit or hold funds outside approved provider terms. Keep the advance dedicated to materials; if advance transfer is reversed or raw funding fails, pause and flag. Recognize fees on delivery/commercial completion, independent from member payout timing. Track collection, fee reserve, fee recognition, refunds, provider costs and transfers separately. Internal revenue report via read-only secure CLI/database report, not admin UI. Only aggregate report for team; no arbitrary private access.

Cancellation/refunds: before payment close request and release holds. After payment record reason, stage, agreed cost incurred, buyer/leader agreement and refund amount; no arbitrary non-refundable terms. Prototype default: full refund for SHG unable to fulfill before production; once work starts require explicit documented resolution; no automatic decision by AI. Reverse or adjust platform fees proportionately to refunded eligible base amount and buyer fee according to agreed terms; full refund reverses full fees. Keep captured/refunded/transfer amounts reconcilable and never dispatch if net verified payment is below current payable. Use provider refund API in test mode where configured, clearly simulate otherwise. Handle failure/retry and maintain audit. Real cancellation, chargeback and tax policy requires validation before launch.

### 5.6 Production Guardian and What-If (F15, F17–F19)

After activation, members submit incremental progress with explicit units, date, task ID, notes and blockers. Server validates quantity and prevents double count; track produced, inspected, accepted, rework, rejected and collected separately. Stage throughput is not added across stages as finished product. Dashboard shows actual final-stage progress, schedule risk, overdue milestones, material shortages and buyer-safe summary. Recompute on each material event and periodic job or explicit refresh. No fake live feed. Agent proposes corrective actions (reallocate consenting members, replenish stock, revised delivery with buyer approval). Leader approves; scope/consent checks remain enforced. Simulations clone inputs and run same deterministic services without live changes, compare original/revised forecast, cost, capacity and bottleneck.

Unique batch ID, associated order, stage, member/task, quantities, timestamp, QC and rework history, collection and shipment. Leader physically consolidates products; track collected/ready state and exact accepted required units. No shipment until all required accepted goods ready and full verified payment.

### 5.7 Human QC and AI performance (F20–F21)

Physical reviewer (leader/delegated member) uses product-specific checklist, e.g. dimensions, stitching, handles, print, finish, stains. Record inspected, accepted, rework and rejected quantities, defect reason, notes, reviewer, time. Sum of outcomes equals inspected quantity; rework becomes task and needs reinspection. Correct records by audited correction, not destructive edits. No computer-vision inspection or AI pass/fail. Optional ordinary photos as supporting evidence only.

Calculate completion, timeliness, first-pass acceptance, rework/defect rates using actual denominator and sample size. AI analyzes trends, suggests training/equipment/process checks; distinguish verified fact vs hypothesis. Show member's own insights and leader's authorized operational view. If composite score used, proposed unvalidated weights: completion 30%, timeliness 25%, human quality 35%, reporting 10%; label advisory, show components, no score with insufficient data, account for approved absences/external blockers; no public ranking, automatic wage deductions or allocation exclusion. Member can correct/dispute.

### 5.8 Contributions, payout and Trust Ledger (F25–F28)

Record direct work at agreed rates (per accepted unit/hour/task according to group-approved compensation terms) and invisible labour (procurement, sorting, coordination, packing, QC, transport assistance, training). Same contribution cannot be paid twice; agreed rate fixed in accepted assignment; rework compensation rules agreed upfront. No auto deductions based on AI score. Leader verifies contribution; member reviews own record and raises correction. Compute versioned payout proposal with individual amounts, totals, actual materials/other costs, platform seller fee, group surplus. Do not treat group surplus as member earnings unless separately group-approved. No double payouts. Earned, approved, paid and pending distinct.

Group approval mandatory, not leader alone. **Prototype governance default, pending real-group validation:** all eligible active group members are invited to review, majority of eligible voters approve (floor(N/2)+1), at least two distinct approvals including at least one non-leader member, leader approval also required. For a group too small, block and flag governance configuration. Each member one vote per version; material edits invalidate votes; unresolved dispute blocks settlement. Only permitted summary and own amount visible, not others' private records. After approval, freeze proposal and simulate group bank payout; recorded paid only after simulated settlement confirmation. Support failed/retry; unique payout idempotency. Real payout provider and group rules need validation. Group voting approval and per-member financial privacy coexist. Default final payout after order delivery and payment reconciliation; do not imply wages legally must wait if prior compensation agreed.

Trust Ledger: append-only application audit events (actor, tenant, entity, action, before/after relevant non-secret fields, timestamp, correlation id). Include membership, quote versions, consent, inventory, progress, QC, contribution approval, payment/refund events, vote, payout. Corrections append new events; restrict views by role. Not blockchain, not a claim of tamper-proof infrastructure.

### 5.9 Language, voice and offline (F29–F31)

Use i18next Hindi/English translation resources, persisted user choice, human-reviewed Devanagari labels, rupee/date formatting. Every member can read or hear own work, rates, earnings, payout status and approval records. Voice architecture: browser Speech-to-Text (hi-IN/en-IN) → Gemini intent parsing/authorized tool call → structured response → confirmation for any change → validated backend → browser speech synthesis. Example intents: today's tasks, earnings, deadline, pending payment, accept/decline invitation, update progress, material shortage, availability. For sensitive changes show exact action/amount/quantity and request confirmation. No background microphone; permission and stop button; avoid storing raw audio; no unrestricted data sent to model. Browser support varies; text/manual and read-aloud fallback when unavailable. Do not claim fully offline AI/voice.

PWA manifest, service worker, app icons, install instructions, responsive app shell, HTTPS in deployment. Cache only appropriate assets and last authorized task view; IndexedDB per account for draft progress/contribution. Pending indicator; idempotent sync after reconnect; server validates membership/task/version, rejects stale or conflicting updates and offers resolution. Clear private cached data on logout; never cache financial approval tokens or other users' data. Payments, approvals, confirmed allocations, live AI require online server. No false sync success. PWA is app experience for this prototype, not a native APK; if organizers require APK consider Capacitor after requirements verified.

## 6. End-to-end flow and state gates

1. Leader registers demo SHG; members register/join; leader approves skills and membership; leader sets catalog, BOM, rates, inventory/capital.
2. Buyer logs in, searches manually or AI, selects one SHG and sends request without payment.
3. Leader receives request, runs preliminary Promise Engine and pricing, checks capacity/resources, proposes allocation.
4. Leader sends invitations; members accept/decline/counteroffer; replan until sufficient consent. Leader approves final plan and quote. Reserve resources with expiry. If infeasible revise or decline.
5. Buyer accepts quote with base P, 2% buyer fee and full/advance options. Pay using Razorpay test checkout; verify server-side. Full or raw advance captured and funding ready → activate production. Do not activate unpaid/expired orders.
6. Leader procures/reserves/issues raw materials. Member updates tasks and blockers. Production Guardian forecasts risk; agent and What-If support approved changes.
7. Human QC accepts/reworks/rejects batches; record defects; AI analyzes patterns. Consolidate all accepted units. If insufficient, rework/replace or negotiate revised terms/refund.
8. If partial, notify buyer to pay balance. Verify full net payment and all accepted/collected units. Leader records third-party courier and tracking. Buyer tracks delivery and confirms receipt (demo delivery updates explicitly labeled).
9. Order commercial completion recognizes 2% + 3% revenue; reconcile fee reserve, refund, simulated transfer. Group reviews actual contributions, approves payouts; simulate transfers; members see/hear their own earned/paid/pending data. Record audit throughout. Commercial and payout completion are distinct.

| Dimension | Example states |
|---|---|
| Request/quote | REQUESTED → PLANNING → INVITING → QUOTED → ACCEPTED; alternatives REVISED/DECLINED/EXPIRED/CANCELLED |
| Fulfillment | NOT_STARTED → IN_PRODUCTION → QC_REWORK → READY → DISPATCHED → DELIVERED → COMPLETED; BLOCKED/CANCELLED/REFUND_REVIEW |
| Payment | UNPAID → ADVANCE_CAPTURED or FULL_CAPTURED → FULL_CAPTURED → RECONCILED; FAILED/REFUND_PENDING/PARTIALLY_REFUNDED/REFUNDED (attempts separate) |
| Invitation | PENDING → ACCEPTED/DECLINED/COUNTEROFFERED/EXPIRED/WITHDRAWN |
| Task/batch | PROPOSED → CONFIRMED → ACTIVE → SUBMITTED → QC_ACCEPTED/REWORK/REJECTED → COLLECTED |
| Payout | DRAFT → REVIEW → DISPUTED or GROUP_APPROVED → SIMULATED_PAID/FAILED |

Transitions enforced server-side. Quote acceptance and resource reservation atomic; expired hold prevents payment or triggers reconciliation if gateway late. Store separate payment, commercial fulfillment and payout states. No full payment or no QC acceptance = no dispatch. Notifications in-app persisted; email/SMS/WhatsApp optional adapter, no paid dependency mandatory.

## 7. AI architecture and boundaries

One scoped tool-using operations agent, plus buyer discovery and voice entry; not a separate LLM for each feature. Use Gemini server-side with structured tool calls and schema validation. LangGraph.js optional if orchestration complexity warrants it. Tools: findPublicSHGs, getAuthorizedOrder, getTwin, checkInventory, calculatePrice, assessWorkingCapital, planCapacity, recommendAllocation, forecastRisk, simulateScenario, analyzeQC, getOwnEarnings/getOwnTasks. Agent chains relevant tools on request (order analysis, bottleneck → alternative plan); monitoring invoked on data updates/periodic task. Return evidence IDs, data timestamps, assumptions, reasons and suggested actions. AI never accesses another tenant, invents records, runs arbitrary SQL/code, approves payments/QC/payout, changes wages or assigns extra work without consent. Treat user/product text as untrusted data, validate outputs, limit tool calls, timeout, redact unnecessary personal data, avoid raw bank data. Manual deterministic path remains usable on API failure. Explicitly label simulated AI fallback, never describe mock responses as live model output.

## 8. Suggested data model (implementation design, not fixed schema)

Use PostgreSQL, Prisma migrations, UUIDs, timestamps, tenant keys, foreign keys and constraints. All monetary fields integer paise (BigInt/appropriate safe serialization); no floats for fees. Index tenant/status/date, unique external IDs and idempotency keys. Suggested entities:

| Area | Entities and essential fields |
|---|---|
| Identity | User, Session, BuyerProfile, Address, SHG, Membership, JoinRequest, InviteCode, MemberSkill, Availability, Resource |
| Catalog | Product, ProductImage, BOMItem, ProductionStage, StageRate, SkillRequirement |
| Inventory | Material, InventoryLot, Reservation, Procurement, MaterialIssue, InventoryMovement |
| Demand | OrderRequest, Order, QuoteVersion, QuoteLine, FeeSnapshot, CapacityHold |
| Planning | FeasibilityRun, WorkPlan, WorkInvitation, Assignment, ScheduleSlot, SimulationRun |
| Production | Batch, StageTask, ProgressEvent, Blocker, Inspection, Defect, ReworkTask, CollectionEvent, Shipment |
| Finance | CostEstimate/ActualCost, PaymentInstallment, PaymentAttempt, GatewayEvent, Refund, SettlementEntry, FeeRecognition |
| Compensation | Contribution, PayoutProposal, PayoutLine, Review/Dispute, PayoutVote, PayoutTransfer |
| Support | Notification, AuditEvent, AIAnalysis, SyncMutation |

Keep estimated/actual values separate; quote and fee versions immutable once accepted. Make snapshot inputs reproducible. Store UTC instants and display Asia/Kolkata; explicit local calendar dates for working days. No secrets or actual card/bank credentials in entities. Use transactions and row/version locks for reservations, payment idempotency and payout approval.

## 9. API contract outline

REST /api/v1; JSON schemas (Zod or equivalent), pagination, consistent error codes, auth and tenant checks. Example endpoints (names may adapt):

- /auth/register, /auth/login, /auth/me, /auth/logout; /shgs, /shgs/:id/join-requests, /members/me/availability; /catalog/products, /discovery/search, /discovery/ai.
- /orders/requests, /orders/:id, /orders/:id/feasibility, /orders/:id/price, /orders/:id/work-plans, /invitations/:id/respond, /orders/:id/quote, /quotes/:id/accept; /inventory/materials, /inventory/movements.
- /orders/:id/payments/checkout, /payments/verify, /webhooks/razorpay (raw body), /payments/:id/refunds, /orders/:id/tracking; payment stage selected by server.
- /tasks/:id/progress, /tasks/:id/blockers, /batches/:id/inspections, /batches/:id/collect, /orders/:id/dispatch, /orders/:id/delivery, /orders/:id/simulate.
- /contributions, /payouts/:id/review, /payouts/:id/vote, /payouts/:id/settle-demo, /members/me/earnings, /audit, /notifications, /assistant, /sync.

Endpoint labels do not grant rights. Require explicit server-side transitions, version/ownership checks; user-supplied amount/role/tenant must not override records. Webhook authentication separate from user sessions. Never put sensitive information in public errors/logs.

## 10. Technical stack and quality attributes

Recommended React + TypeScript + Vite, Tailwind, shadcn/ui or accessible equivalents, Recharts, react-i18next; Node.js + Express + TypeScript; PostgreSQL + Prisma (Neon or local); JWT/session with secure HttpOnly cookies and bcrypt/Argon2 password hash; Gemini API, optional LangGraph.js; Razorpay Test Mode, optional Route test; Cloudinary or safe local demo image adapter; Web Speech API; IndexedDB/PWA; Vercel/Render or equivalent hosting. Check official docs and compatible stable versions at implementation; lock dependencies. Prefer monorepo apps/web, apps/api, packages/shared with shared schemas and service boundaries. Local Docker PostgreSQL optional. No need for microservices.

Security: server-side authorization, validated input, CSRF defenses appropriate to cookie auth, CORS allowlist, rate limits on auth/AI/payments, upload type/size validation, safe rendering, no PII in logs, secure cookies in production, secrets only via env, no real KYC data or card storage. Protect demo-only endpoints and prohibit them outside explicit demo mode. Verify accessibility, mobile layout, loading/error states and recovery. Core workflows work with AI unavailable. Target smooth operation on low-end Android and variable network; measure performance rather than claim it. Polling/refetch acceptable for synchronized demo; WebSocket optional. Tests with fixtures for financial, scheduling, role and failure paths. Use backups/migrations for persistent data.

### 10.1 Responsive design and mandatory public deployment

- Build a fully responsive mobile-first website compatible with smartphones, tablets, laptops and desktops. Automatically adapt navigation (mobile bottom navigation/drawer, desktop sidebar or header), dashboards, charts, product cards, forms, dialogs and tables to viewport size. No unwanted page-level horizontal scrolling; long tables may use a deliberate contained scroll region or mobile card layout.
- Ensure touch-friendly buttons, readable text, fast loading, accessible labels/contrast, loading/error states and keyboard usability. Optimize images and route bundles, and verify on constrained mobile connections. All core workflows must work in both mobile and desktop browsers; device-dependent voice/PWA features must provide functional text/browser fallbacks, not block core actions.
- Use the same deployed API and persistent PostgreSQL database across devices. Keep domain logic in a versioned API suitable for future Android and iOS clients; do not make core workflows browser-local or build separate data silos. PWA installation is optional for judges.
- Public deployment is a required prototype deliverable, not optional documentation. Use suitable hosting (e.g. Vercel web, Render API, Neon PostgreSQL), configure HTTPS, production origins/CORS/session handling, SPA routes, migrations, safe demo seed, provider test credentials/webhooks and runtime health checks. Never put private keys in frontend, repository or public docs. Use only fictional/test data and test payments.
- Provide a working shareable HTTPS website URL that judges can open in an incognito browser on phone or laptop without installing anything, joining a developer workspace or possessing a hosting account. Include clearly labeled demo login credentials for buyer, leader, approved member and unaffiliated member (same member role, not a fourth dashboard). Permit demo registration and join request approval; protect demo endpoints and isolate demo data from any future production data. Do not expose shared administrative/reset credentials or any real personal information.
- Test at minimum 360, 390, 768, 1024 and 1440 px viewport widths, portrait mobile and desktop, and verify a cross-device persisted order and new-member application. Check Chrome/Android and a second available browser; record actual device/browser coverage and any untested cases. Verify final URL, API connectivity, auth, deep links, test checkout and core role journeys from outside localhost.
- Public test deployment is requested; use user-authorized hosting accounts and credentials. If missing account access, keys, hosting quota or a provider limitation prevents deployment, report the exact blocker and provide reproducible deployment steps. Do not invent a URL, claim an untested site is live, create paid resources without approval or switch to live payments. Public deployment does not mean production commercial readiness.

## 11. Prototype delivery plan

Phase 1 foundation: project skeleton, theme, auth, three role dashboards, SHG membership, catalog/seed and tenant tests. Phase 2 commerce: search, request, quote and leader notification. Phase 3 intelligence: Digital Twin, inventory, deterministic costing, feasibility, consent planner and agent adapter. Phase 4 production: tasks, progress, alerts, QC/rework, batches, What-If, buyer tracking. Phase 5 finance: Razorpay checkout/verification/refunds, two methods, 2% + 3% split ledger, dispatch gate, contributions/payout/group approval, internal report. Phase 6 accessibility and AI: real Gemini tool calls, discovery, performance, voice, localization, PWA/offline. Phase 7 end-to-end tests, demo script, mandatory public HTTPS deployment, external smoke tests and implementation status. Build an early vertical slice with simulated payments to test state flow, then wire verified provider; do not leave it mock-only without disclosure. P0 first but target all 31, no feature silently omitted.

### 11.1 Required demo data and walkthrough

Seed at least three fictional independent SHGs with distinct catalogs; one has 10 consent-capable members and 500-jute-bag order capability, another has capacity shortage, another offers different goods. Seed buyer, leader, approved member and unaffiliated member test accounts (no personal details), realistic BOM, rates, calendars and stock. Demo quote example P ₹50,000, raw cost ₹20,000, direct labour ₹13,000, support labour ₹3,000, other costs ₹4,000 → C ₹40,000; seller proceeds ₹48,500; surplus ₹8,500. Buyer fee ₹1,000; seller commission ₹1,500; total ₹51,000; 20,000 + 31,000 or full prepaid. Group-approved actual rates should reconcile with seeded totals. Provide demo reset only locally/test. Use a single order shown across laptop buyer/leader and phone PWA member.

Walkthrough: login → AI/manual search → request → leader feasibility with reasons → pricing/underpricing alert → invitations and counteroffer → final quote → advance test checkout → material issue → member Hindi voice or text progress → leader risk/simulation → QC defect and rework → consolidate 500 good units → balance test payment → dispatch/tracking → delivery → payout review and votes → simulated payout and internal revenue report. Also show full prepaid path in tests or second seeded case. Clearly distinguish real workflow/AI/test gateway/simulated physical delivery and transfer.

## 12. Acceptance test matrix (minimum)

| Test | Pass condition |
|---|---|
| Roles/tenant | Exactly three entry roles; cannot elevate via URL/body; cross-SHG and other buyer/member data denied |
| Membership | Register without any group or code; browse open groups, submit and track request, notify leader, approve/decline, unlock only on approval; reject duplicates and unauthorized access; skills persist |
| Responsive/public deployment | All core journeys at 360/390/768/1024/1440 px; no unwanted horizontal overflow; public HTTPS URL opens incognito without hosting account; demo logins and cross-device persistence verified |
| Discovery | Only real seeded listings, explains criteria, no fabricated match, no cross-SHG order |
| Feasibility | Short stock/zero capacity/bottleneck/absent member alters output; holds prevent double booking |
| Consent | Decline not assigned or penalized; counteroffer respected; changed rate/work requires renewed consent |
| Pricing | C ₹40k, P ₹50k gives ₹48.5k proceeds, ₹8.5k surplus, ₹51k buyer total, ₹2.5k fees; below-cost warning; only seller 3% in formula |
| Advance | Raw ₹20k, remaining ₹31k; no advance commission; invalid/zero or cash-infeasible partial disabled |
| Checkout | Amount computed server-side; stale quote or wrong owner rejected; valid capture advances stage; invalid signature/duplicate/failed webhook does not |
| Settlement | Full/partial totals equal; fee reserve not earned until commercial completion; refund adjusts ledger; no real transfers in demo |
| Production | Verified funding/consent required; no negative or excess progress; updates visible to authorized roles |
| QC | Human only; rework reinspected; count reconciliation; no dispatch before exact accepted and collected quantity plus full verified pay |
| Tracking | Correct order status to buyer; no worker private data; courier demo labels |
| Payout | Direct/support amounts reconcile; group voting not leader alone; revision resets votes; dispute blocks; repeat transfer safe |
| AI | Actual authorized data/tools; prompt injection and tenant attempts rejected; failure fallback labeled |
| Offline/voice | Hindi and English critical paths; explicit confirmation; drafts sync once; logout clears personal cache |
| Audit | Key mutations append events, no secrets, correct scoped views |

## 13. Research, impact and business validation

Public research page: problem, proposed workflow, reasons for design, evidence status and pilot roadmap. Benchmark eSARAS, GeM SARAS, ONDC and conventional marketplaces without unsupported claims. Pilot proposal: 3–5 SHGs in one product category; capture baseline and trial measures: on-time delivery, fulfillment rate, rework/defects, net SHG earnings, member payout disputes, pricing completeness, forecast error/risk alert accuracy, accessibility success, buyer repeat intent. Obtain informed consent and anonymize. The original vision-accuracy KPI is replaced by human-recorded QC and risk insight measures. No invented survey results. Optional later revenue opportunities: B2B dedicated coordination and institutional/NGO/CSR contracts; not MVP charges. Validate approved 2%/3% against gateway costs, buyer willingness and SHG net earnings during pilot; implement the approved rates now, do not silently change.

## 14. Non-goals and unresolved implementation defaults

Excluded: fourth/admin dashboard, public admin role, multi-SHG cooperative orders, native APK as mandatory, vision QC, own delivery/fleet, own material marketplace, retail cart/wishlist, automated courier API, blockchain, COD, zero-advance postpaid, fixed advance percentage, lending/EMI, live bank payouts, official government verification claims, public worker ranking, AI autonomous financial decisions. Future scope may revisit selected items only after approval. No actual buyer/SHG money or private real bank data in prototype.

Open real-launch decisions: exact legal/KYC and Route eligibility, settlement timing/refund terms and tax treatment, who bears provider charges, real group payout quorum, membership policy, OTP provider, native APK requirement, actual rates/costs and pilot validation. Prototype defaults in this PRD (majority voting, one membership, quote/invitation expiry, below-cost quote block, PWA and suggested stack) are explicit engineering assumptions, not user-approved production governance. Suggested expiry: invitation 48h and quote hold 24h, configurable; adjust when group needs differ. Do not bypass explicit approved requirements to accommodate these defaults.

## 15. Source and revision record

- Original submitted proposal: DOC-20261120-WA0004.pdf, Womenova, 10 slides; problem, gap, core features, original workflow, stack and pilot. Original computer vision, payment-first and sample 8% rate superseded by discussion.
- Earlier Womenova_PRD_v1.0.md (15 Dec 2026), revised here to incorporate all subsequent approved product decisions.
- Conversation decisions through 16 Dec 2026: three roles/no admin, multiple independent SHGs, human QC, lavender theme, material-cost advance, full payment before dispatch, Razorpay, 2% buyer + 3% SHG fees. v2.1 additionally makes unaffiliated-member onboarding and public responsive deployment explicit and mandatory.
- Razorpay provider references for implementation: https://razorpay.com/route/ ; https://razorpay.com/docs/payments/ ; https://razorpay.com/blog/payment-gateway-webhooks-india/ ; https://razorpay.com/blog/payment-gateway-testing . Verify current API docs and account capabilities before implementation/live deployment.

**Definition of done:** a persistent, demonstrable buyer-to-payout functional prototype with all three roles, 31 features implemented at the stated scope or explicitly marked incomplete with test evidence, no contradictory payment or admin flow, real data-driven backend, reproducible local setup, and a verified public shareable HTTPS demo with judge credentials. If deployment is blocked, explicitly mark this requirement incomplete. A working UI alone is not sufficient.
