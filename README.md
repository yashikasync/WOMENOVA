# WOMENOVA

Womenova is a browser-based hackathon demo for bulk orders between buyers and women-led self-help groups. A buyer requests a quote, the group checks costs and capacity, members consent to work, and the group verifies contributions and votes on payouts.

## Run locally

Use Node.js 24 and npm. From this directory in PowerShell:

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Open [Womenova on localhost](http://localhost:4173). The local database is created in `.data/postgres` on first launch. The same records remain across browser sessions and process restarts. Local development with hot reload uses `npm.cmd run dev` and [port 5173](http://localhost:5173). Copy `.env.example` to `.env` before configuring optional credentials. Keep that file out of Git.

## Demo accounts

For a fresh checkout, copy `.env.example` to the Git-ignored `.env` and choose a private password of 10 to 128 characters for `WOMENOVA_DEMO_PASSWORD` before the first launch. The seeded accounts use that password. A database created without a configured value gets a random, undisclosed password for the seeded accounts. To try seeded logins later, start with a new database path and configure a password before seeding it. Existing databases keep their credentials. All identities, groups and records in the seed are fictional.

| Role | Email |
| --- | --- |
| Buyer | buyer@womenova.demo |
| SHG Leader | leader@womenova.demo |
| SHG Member | member@womenova.demo |
| SHG Member awaiting membership (test fixture) | applicant@womenova.demo |

See the [approved requirements](docs/requirements/APPROVED_UPDATES.md), [demo walkthrough](docs/DEMO_SCRIPT.md), [functionality audit](docs/FUNCTIONALITY_AUDIT.md), [research notes](docs/RESEARCH.md), [architecture](docs/ARCHITECTURE.md), [API](docs/API.md), [deployment](docs/DEPLOYMENT.md) and [security and rollout boundaries](docs/SECURITY_AND_LIVE_LAUNCH.md).

## Verification commands

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run test:browser
```

The browser suite uses installed Chrome and Edge and starts a separate local database. The browser harness starts an isolated in-memory database on port 4326. The API integration suite separately tests on-disk database restart persistence. The aggregate financial report uses `npm.cmd run report`; it prints integer paise and excludes individual records.
