# Public demo deployment

**Deployment status — release held.** The Render account is available and the repository contains a Blueprint. Close the outstanding implementation and provider acceptance items in the functionality audit before publishing a public service.

## Initial account setup

1. Sign in or create an account at the [Render dashboard](https://dashboard.render.com/). You can use GitHub sign-in. Complete any account verification and approve only the GitHub repository access needed for WOMENOVA.
2. Create a private repository in your GitHub account and push this project’s `main` branch. Keep environment secrets in the hosting dashboard.
3. In Render, choose **New → Blueprint** and select the WOMENOVA repository. Review the web service and PostgreSQL plan before creating them. The repository Blueprint uses free plans. [Render Blueprint configuration](https://render.com/docs/blueprint-spec)
4. If judging access must last more than 30 days, use a longer-lived PostgreSQL instance and set its connection string as `DATABASE_URL` on the web service. The free Render web service can sleep between visits, and the free Render PostgreSQL instance expires 30 days after creation. [Render free-tier limits](https://render.com/docs/free) · [Neon PostgreSQL connection setup](https://neon.com/docs/connect/connect-from-any-app)
5. Deploy the web service. The stock Build Command is `npm ci --include=dev && npm run build`, and the Start Command is `npm start`. Render supplies its HTTPS origin through `RENDER_EXTERNAL_URL`. Set `APP_ORIGIN` only if using a different canonical domain.
6. Visit the public URL and check `/api/v1/health`. From an incognito browser, open a product deep link, sign in with each judge account, and exercise the buyer, member and leader workflows in separate browser contexts. Verify the same order and membership application appear across devices.

## Provider accounts

The shipped Blueprint enables a fictional payment adapter. To validate Razorpay, create or sign in to a Razorpay account and use Test Mode. Add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` in the hosting dashboard, then set `PAYMENT_ADAPTER=razorpay_test`. Configure a Test Mode webhook for `payment.captured` at the deployed `/api/v1/webhooks/razorpay`. The app accepts only a test key ID prefix and verifies the checkout signature and provider capture. [Razorpay Test Mode](https://razorpay.com/docs/payments/dashboard/test-live-modes/) · [Checkout integration](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps) · [Webhook validation](https://razorpay.com/docs/webhooks/validate-test)

Create a Gemini key in Google AI Studio and add `GEMINI_API_KEY` directly to the hosting dashboard. Set `GEMINI_MODEL` if selecting a different function-calling model from the default. With missing or unavailable credentials, the assistant reports the rules-based fallback. [Google AI Studio API keys](https://aistudio.google.com/docs/api-key) · [Gemini function calling](https://ai.google.dev/gemini-api/docs/function-calling)

Razorpay Route transfers, bank payouts and courier handoffs are simulated for this prototype. Provider secrets belong in the hosting dashboard or local `.env`.
