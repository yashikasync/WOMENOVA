# Architecture

`apps/web` contains the React and TypeScript website. `apps/api` contains the Express REST API and its deterministic domain rules. `packages/shared` defines the data contract, role names and money formatting. Express serves both the production web bundle and the API on the same origin. Vite proxies requests locally when using hot reload.

`db/migrations` creates one table per kind of record, with checks for impossible stock, batches and double payments, and an audit table that refuses edits and deletions. The server applies new migration files on start. Each change locks one revision row, validates role and entity access, updates a copy of the state, and saves only the rows that differ in one database transaction. Records from the first version, which used a single JSON row, are imported once. Postgres serves public deployments. The local client embeds PGlite for a dependency-free Postgres startup. Writes run one at a time, and the state stays in memory between requests. This suits a prototype. A busy public service would need finer locks and queries per page.

A login stores a SHA-256 digest of a random session token. Scrypt hashes passwords and emailed codes. A sign-up waits in `email_codes` until its code is entered, and only then becomes an account. Each code is tied to a secret held by the browser that asked, so nobody else can use up its tries. `apps/api/email.ts` sends codes through Brevo's HTTP API. Phone numbers are optional, unique and not verified. Secure host-only cookies protect hosted sessions. Browser requests omit private database and provider credentials.  The API guards orders, membership, task writes, payouts, and Gemini tools by the authenticated role and entity relationship. Views for buyers, members, and leaders select different fields from the same database.

The availability planner and price engine run on the server. The quote captures cost, fee and resource terms. A captured installment activates accepted work. Human QC records outcomes per batch. Exact consolidation and full net payment gate dispatch. Completed delivery recognizes the platform fee, separately from group-approved simulated member payouts.

Browser drafts remain in an account-scoped localStorage key. Draft progress carries the current task version and a mutation ID. Support contribution drafts use a unique reference. The server deduplicates submissions and rejects stale versions. The browser clears drafts on sign-out, with explicit resend when online. The browser can reopen its public app shell and show locally saved drafts during a connectivity loss. The static cache excludes API responses. A short-lived per-device marker identifies the last authenticated member for local draft display. Loading private workspace records and committing changes require the API.

The browser Speech API handles recognition and synthesis where supported in Hindi and English. The server calls Gemini through the `@google/genai` SDK, and Gemini invokes role-scoped, read-only tools in `apps/api/ai`. When Gemini is not used, the server window says why, without the key, the question or the answer. An answer that contains a number missing from the tool results is thrown away. Without Gemini, or when it fails, the server calculates the answer from the same records and says so. Questions and answers are not stored; only the tools used and the outcome are. Progress, availability and invitation replies proposed from speech or text need the member's confirmation and go through the ordinary checked endpoints.

The built-in imagegen tool generated the illustrations used as WebP assets in `apps/web/public/images`. `workshop.webp` depicts a jute workshop with two women sewing in Jaipur. The three catalog images came from a still-life triptych of jute totes, block-printed cotton linen and candle tins. All imagery is illustrative.

Group cards on the member's pages use the photo of the group's first published product. A group without one gets a craft photo marked "Example photo". These come from Wikimedia Commons and may be used without credit:

| File | Source | Licence |
| --- | --- | --- |
| `pottery.webp` | [Making pottery](https://commons.wikimedia.org/wiki/File:Making_pottery_(Unsplash).jpg), Jared Sluyter | CC0 |
| `weaving.webp` | [Unfinished Business](https://commons.wikimedia.org/wiki/File:Unfinished_Business_(Unsplash).jpg), Igor Ovsyannykov | CC0 |
| `tailoring.webp` | [Seamstress at work](https://commons.wikimedia.org/wiki/File:Seamstress_at_work_(Unsplash).jpg), Kris Atomic | CC0 |
| `food.webp` | [Herbs and spice on board](https://commons.wikimedia.org/wiki/File:Herbs_and_spice_on_board_(Unsplash).jpg), Chinh Le Duc | CC0 |
| `embroidery.webp` | [Chikan embroidery on a saree pallu](https://commons.wikimedia.org/wiki/File:Chikan_embroidery_on_a_saree_pallu.jpg), आशीष भटनागर | Public domain |
