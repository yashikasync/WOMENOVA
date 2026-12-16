# WOMENOVA provider setup and Render deployment

**Current state — preparation and local verification.** Your Render account is ready. WOMENOVA’s public release is held pending the remaining acceptance criteria in the [functionality audit](FUNCTIONALITY_AUDIT.md). Use the protected preview for hosted verification. Share the public URL only after the release checks pass.

## 1. Configure the providers locally

1. Open [Google AI Studio API Keys](https://aistudio.google.com/apikey). Create a Gemini key for a project you control and save it in the existing Git-ignored `.env.audit` in WOMENOVA as `GEMINI_API_KEY`. The configured model ID is `gemini-3.5-flash-lite`. [Google’s API key setup](https://ai.google.dev/gemini-api/docs/api-key)
2. In the [Razorpay Dashboard](https://dashboard.razorpay.com/), select **Test Mode**. Go to **Account & Settings → API Keys** and generate the test key pair. Set `RAZORPAY_KEY_ID` to its `rzp_test_` ID and `RAZORPAY_KEY_SECRET` to its secret in `.env.audit`. Use the Razorpay test instruments when completing checkout. [Razorpay API keys](https://razorpay.com/docs/payments/dashboard/account-settings/api-keys) · [Test cards](https://razorpay.com/docs/payments/payments/test-card-details/)
3. Generate a separate random webhook secret in your password manager and put it in `.env.audit` as `RAZORPAY_WEBHOOK_SECRET`. Use that same webhook secret when configuring the Razorpay event destination later. Keep the API keys, webhook secret and preview passphrase in your local ignored file or the Render secret editor. [Razorpay webhook settings](https://razorpay.com/docs/webhooks/setup-edit-payments)
4. From the existing WOMENOVA folder, run the provider check. It checks catalog grounding and creates a Razorpay Test Mode order for the exact material advance. It does not complete a checkout or submit a refund.

```powershell
git check-ignore .env.audit
node --env-file-if-exists=.env.audit tests/providers.check.ts
```

To test Checkout against a separate local database from a fresh PowerShell window, run the following in WOMENOVA after a normal build. Open [localhost:4182](http://localhost:4182). The default local mock demo at port 4180 can stay open during this check.

```powershell
npm.cmd run build
$env:PORT = '4182'
$env:APP_ORIGIN = 'http://localhost:4182'
$env:LOCAL_DB_PATH = '.data/provider-acceptance'
$env:PAYMENT_ADAPTER = 'razorpay_test'
node --env-file=.env.audit apps/api/main.ts
```

## 2. Set up a protected Render preview

1. Create a private GitHub repository and push the existing WOMENOVA branch. Use `git remote -v` first. Add a remote for WOMENOVA without replacing any unrelated remote. Give Render access only to that repository. Verify `.env.audit`, `.env`, `.data` and browser traces remain ignored.
2. In your existing [Render dashboard](https://dashboard.render.com/), select **New → Blueprint** and connect the WOMENOVA repository and its `main` branch. Review the pricing and the changes Render proposes. The checked-in Blueprint uses free web and PostgreSQL plans. A free Render PostgreSQL database expires 30 days after creation. If the judging window extends beyond that, use another approved PostgreSQL instance and its connection string. [Render Blueprint setup](https://render.com/docs/infrastructure-as-code) · [Render free-tier limits](https://render.com/docs/free)
3. Enter `GEMINI_API_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in the Blueprint prompts or the service’s **Environment** panel. Set `WOMENOVA_PREVIEW_TOKEN` to a separate random passphrase of at least 24 characters. Leave `WOMENOVA_PUBLIC_RELEASE` unset. The Blueprint sets `PAYMENT_ADAPTER=razorpay_test`, configures the database connection, runs `npm ci --include=dev && npm run build`, and starts `npm start`. Render supplies the canonical HTTPS origin. Pushes alone do not start a service deploy in this configuration. [Render environment variables](https://render.com/docs/configure-environment-variables) · [Blueprint reference](https://render.com/docs/blueprint-spec)
4. After deployment, check the service’s HTTPS `/api/v1/health` for `status: ok` and `adapter: razorpay_test`. The site should require the preview user `womenova` and the preview passphrase before it displays the application or its data. Browser login as Buyer, SHG Leader or SHG Member happens after the preview prompt. The health endpoint and Razorpay-signed webhook are reachable for checking.
5. Back in Razorpay Test Mode, select **Accounts & Settings → Webhooks → Add New Webhook**. Set the endpoint to your Render service URL plus `/api/v1/webhooks/razorpay`, use the separate webhook secret, and subscribe to `payment.captured`. Enable or confirm automatic capture for the test account. Check the webhook delivery response and WOMENOVA receipts with a genuine Test Mode payment. [Razorpay webhook setup](https://razorpay.com/docs/webhooks/setup-edit-payments) · [Webhook verification](https://razorpay.com/docs/webhooks/validate-test) · [Standard Checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps)

## 3. Accept the hosted build and release it

- Confirm the Gemini answer shows the grounded provider result and cites a published product. Exercise leader order risks and a scoped member question.
- Complete an advance and balance, plus a separate full prepaid order, using Test Mode. Check the Razorpay capture and delivered webhook, the buyer receipt, the dispatch gate and a sandbox refund. Preserve the deliberate simulated SHG settlement and bank payout.
- Check the same order, member approval and demo logins from two separate browser sessions. Repeat a reload, a service restart, and an offline draft resume. Check the judge journey and voice on a physical phone where the browser supports it. Verify the remaining acceptance rows in the audit.
- After those checks and the open acceptance items pass, set `WOMENOVA_PUBLIC_RELEASE=true` in the Render service’s **Environment** panel and remove `WOMENOVA_PREVIEW_TOKEN`. Deploy the verified build. Check from incognito that the landing page and product links load over HTTPS, visitor-to-buyer login works, and the judge accounts reach their own workspaces. Use the resulting HTTPS URL as the single public judge link. [Render environment and deploy controls](https://render.com/docs/configure-environment-variables)

The public demo uses the three account roles and the fictional accounts in the [README](../README.md). Share the public HTTPS URL and the demo account credentials after verification.
