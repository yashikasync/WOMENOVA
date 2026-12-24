# Security and rollout boundaries

Use a dedicated demo database and fictional registration, addresses and goods. The demo accounts share one password, which comes from `WOMENOVA_DEMO_PASSWORD` and is never shown on the website. Give it only to people who should test the site, because they can change the shared demo records. Use isolated accounts when reviewing an individual work journey.

The deployment supports Razorpay Test Mode only and requires verification of both signature and exact capture terms. Test transfer allocation, courier tracking and member settlement are demo records. Commercial operation would require an authorized provider settlement design, seller verification, policies on refunds and taxes, and a security and privacy review.

Review gateway logs for late captures or disputed allocations. Automated payout transfers, government verification, delivery integrations and admin UI are outside the approved prototype. The prototype uses one active membership by default and versioned simple-majority payout voting.

Provider keys and database URLs belong in protected environment configuration.
