# Architecture

`apps/web` contains the React and TypeScript website. `apps/api` contains the Express REST API and its deterministic domain rules. `packages/shared` defines the data contract, role names and money formatting. Express serves both the production web bundle and the API on the same origin. Vite proxies requests locally when using hot reload.

`db/001_demo.sql` creates the demo workspace and an append-only application audit table. Each mutation locks the workspace row, validates role and entity access, changes the snapshot, and appends audit events in one database transaction. Postgres serves public deployments. The local client embeds PGlite for a dependency-free Postgres startup. The one-row transaction intentionally serializes writes for this prototype. A sustained high-write deployment would need normalized domain tables and finer-grained locks.

A login stores a SHA-256 digest of a random session token. Scrypt hashes passwords. Secure host-only cookies protect hosted sessions. Browser requests omit private database and provider credentials.  The API guards orders, membership, task writes, payouts, and Gemini tools by the authenticated role and entity relationship. Views for buyers, members, and leaders select different fields from the same database.

The availability planner and price engine run on the server. The quote captures cost, fee and resource terms. A captured installment activates accepted work. Human QC records outcomes per batch. Exact consolidation and full net payment gate dispatch. Completed delivery recognizes the platform fee, separately from group-approved simulated member payouts.

Browser drafts remain in an account-scoped localStorage key. Draft progress carries the current task version and a mutation ID. Support contribution drafts use a unique reference. The server deduplicates submissions and rejects stale versions. The browser clears drafts on sign-out, with explicit resend when online. The browser can reopen its public app shell and show locally saved drafts during a connectivity loss. The static cache excludes API responses. A short-lived per-device marker identifies the last authenticated member for local draft display. Loading private workspace records and committing changes require the API.

The browser Speech API handles recognition and synthesis where supported in Hindi and English. Gemini invokes role-scoped, read-only tools. The fallback searches the same public catalog or uses deterministic workspace data. Progress proposed from speech or text goes through explicit confirmation and the ordinary verified progress endpoint.

The built-in imagegen tool generated the illustrations used as WebP assets in `apps/web/public/images`. `workshop.webp` depicts a jute workshop with two women sewing in Jaipur. The three catalog images came from a still-life triptych of jute totes, block-printed cotton linen and candle tins. All imagery is illustrative.
