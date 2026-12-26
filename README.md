# Womenova

Womenova is a website where buyers place bulk orders with women-led self-help groups (SHGs) in India. A buyer asks for a quote, the group checks its people, materials and dates, members choose which work to accept, people check the quality, and the group votes on how earnings are shared.

It was built for the HackRush hackathon. All people, groups and orders in it are fictional, and no real money moves.

## Start it on Windows

You need [Node.js 24](https://nodejs.org) and, for the browser tests, Chrome and Edge. In PowerShell, in this folder:

```powershell
npm.cmd ci
npm.cmd run setup      # once: creates .env with a private demo password
npm.cmd run build
npm.cmd start
```

Open <http://localhost:4173>. The website and the API run together; the API is at `http://localhost:4173/api/v1`. The first start creates the database and can take up to a minute. Press Ctrl+C to stop. Your records stay for the next start.

| To | Run |
| --- | --- |
| Develop with live reload, at <http://localhost:5173> | `npm.cmd run dev` |
| Start again with fresh demo records (the old database is kept under a new name) | `npm.cmd run setup -- --fresh`, then `npm.cmd start` |
| Print the platform fee report | Stop the site, then `npm.cmd run report` |

## Demo accounts

All of them use the password in `.env`, on the line `WOMENOVA_DEMO_PASSWORD`. It is set when the database is created, so changing it later needs a fresh database.

| Role | Email | What to look at |
| --- | --- | --- |
| Buyer | buyer@womenova.demo | A quote waiting for an answer, an order in production, receipts |
| SHG Leader | leader@womenova.demo | A new request, a blocked machine, units to check, the Digital Twin |
| SHG Member | member@womenova.demo | Work, a payout to vote on, earnings |
| Member without a group | applicant@womenova.demo | Finding and joining a group |

More members are `gul-member-2@womenova.demo` to `gul-member-10@womenova.demo`. The other leaders are `leader-sutra@womenova.demo` and `leader-roshni@womenova.demo`. The [demo walkthrough](docs/DEMO_SCRIPT.md) takes one order from request to payout.

People can also sign in with an Indian mobile number if they added one at sign-up or in their profile. Demo accounts have no inbox, so "Forgot password?" does nothing for them.

## Email codes

New accounts and forgotten passwords need a 6-digit code sent by email. With `EMAIL_MODE=console` in `.env`, the code is printed in the window that runs the site instead. This works only on your computer. New `.env` files have this line; add it to an older one and restart.

To send real emails, remove that line and set `BREVO_API_KEY=` and `BREVO_SENDER_EMAIL=`. The [deployment guide](docs/DEPLOYMENT.md) explains how to get them.

## Connect Gemini and Razorpay Test Mode

Both are optional. Without them, payments are simulated and labelled, and answers are calculated from records and say so. Keys go only in `.env`, which Git ignores. OneDrive may still back that file up if this folder is synced.

**Gemini**

1. Create a key at [Google AI Studio](https://aistudio.google.com/apikey).
2. In `.env`, in this folder, set `GEMINI_API_KEY=` to the key.
3. Restart: press Ctrl+C in the window that runs the site, then run `npm.cmd start` or `npm.cmd run dev` again. The file is read only when the server starts.
4. Run `npm.cmd run check:gemini`. It sends one small real request, and also tells you if the running site started without the key.

When you are signed in, <http://localhost:4173/api/v1/ai/status> makes the same check from the running site. If Gemini cannot answer, the site shows a calculated answer and the server window says why. Google's free tier allows 15 requests a minute for the default model, and one question uses two or three.

**Razorpay Test Mode**

1. In the [Razorpay dashboard](https://dashboard.razorpay.com), switch to Test Mode and generate API keys under Account & Settings.
2. In `.env`, set `RAZORPAY_KEY_ID=` (it starts with `rzp_test_`), `RAZORPAY_KEY_SECRET=` and `PAYMENT_ADAPTER=razorpay_test`, each on its own line, and restart. Live keys are refused.
3. Pay with **Netbanking**: choose any bank, then **Success** or **Failure** on Razorpay's test bank page. No real money moves.

Razorpay cannot send webhooks to `localhost`. The site checks each payment's signature itself, and asks Razorpay about unfinished payments every minute, so no payment is lost.

`npm.cmd run check:providers` tests both services in more depth. It makes real calls and prints PASSED, FAILED or BLOCKED (key missing) for each service.

## Use a PostgreSQL server

By default Womenova runs its own PostgreSQL ([PGlite](https://pglite.dev)) in the folder set by `LOCAL_DB_PATH`. To use a server, set `DATABASE_URL` in `.env`. Tables are created on the first start from `db/migrations`.

## Check your changes

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run test:browser -- --project=chrome
npm.cmd run test:browser -- --project=edge
```

Browser tests use their own temporary database on port 4326, so they do not touch your records.

## More

- [Architecture](docs/ARCHITECTURE.md), [API](docs/API.md), [security and launch limits](docs/SECURITY_AND_LIVE_LAUNCH.md), [deployment](docs/DEPLOYMENT.md)
- [Screenshots](docs/screenshots) of the three workspaces, on a computer and a phone
- [Approved requirements](docs/requirements/APPROVED_UPDATES.md)
