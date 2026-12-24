# Deploy Womenova on Render

To run the site on your own computer, follow the [README](../README.md) instead. The settings Render uses are in [render.yaml](../render.yaml): one free web service and one free PostgreSQL database. **Hosting needs the owner's approval first.**

## 1. Before you start

1. Put the Gemini key and the Razorpay **Test Mode** key pair in your local `.env`, one setting per line. A Razorpay secret is 24 letters and digits. If yours looks longer, the next line has probably been joined to it.
2. Run `npm.cmd run check:providers`. Continue only when Gemini and Razorpay both show PASSED.
3. Check that `git status` does not list `.env`. The GitHub repository is public, so keys and passwords must never be committed.

## 2. Create the site

1. Push the approved commit to `main` on GitHub.
2. In the [Render dashboard](https://dashboard.render.com/), select **New → Blueprint**, connect the repository and choose `main`.
3. Render asks for these values once:

| Setting | What to enter |
| --- | --- |
| `WOMENOVA_DEMO_PASSWORD` | A new password for the demo accounts, 10 to 128 characters. It is used only on the first start. |
| `GEMINI_API_KEY` | The Gemini key |
| `RAZORPAY_KEY_ID` | The Test Mode key ID, which starts with `rzp_test_`. Live keys are refused. |
| `RAZORPAY_KEY_SECRET` | The secret that belongs to that key ID |
| `RAZORPAY_WEBHOOK_SECRET` | A long random text you make up. It is needed only for step 4. |
| `WOMENOVA_PUBLIC_RELEASE` | `true` to let everyone open the site |

4. Do not copy `PORT`, `APP_ORIGIN` or `LOCAL_DB_PATH` from `.env`. Render provides the address and the database itself. With a wrong `APP_ORIGIN`, nobody can sign in.
5. Create the site and wait until it is live. The first start creates the tables and the demo records.

If the web service already exists, Render does not ask again. Add missing values under **Environment** and deploy again.

**To protect the site with a password first,** leave `WOMENOVA_PUBLIC_RELEASE` empty and add `WOMENOVA_PREVIEW_TOKEN`, a random text of at least 24 characters. Visitors then need the user name `womenova` and that text. To open the site later, set `WOMENOVA_PUBLIC_RELEASE` to `true`, remove the token and deploy again. Without either setting, the site refuses to start.

## 3. Check the live site

1. Open the site's address followed by `/api/v1/health`. It should show `"status":"ok"`, `"adapter":"razorpay_test"` and `"gemini":"configured"`.
2. Open the site in a private window and sign in as the buyer, a leader and a member. The demo accounts are in the [README](../README.md).
3. As the buyer, accept the open quote and press **Pay now**. Choose **Netbanking**, any bank, and then **Success** on Razorpay's test bank page. The order should move to production.
4. Ask the assistant one question.

Give the demo password only to the people who should test the site. It is not shown anywhere on it.

## 4. Webhook (optional)

The site checks every payment's signature and asks Razorpay about unfinished payments each minute while it is awake. A webhook also reports payments made while the buyer's browser was closed.

In Razorpay Test Mode, add a webhook for the site's address followed by `/api/v1/webhooks/razorpay`, with the same secret as `RAZORPAY_WEBHOOK_SECRET` and the events `payment.captured`, `payment.failed`, `refund.processed` and `refund.failed`. [Razorpay's webhook guide](https://razorpay.com/docs/webhooks/setup-edit-payments)

## 5. Good to know

- A push does not update the site. In Render, select **Manual Deploy → Deploy latest commit**.
- A free web service sleeps after 15 minutes without visitors, and the next visit takes longer to load. Open the site shortly before showing it.
- A free database stops working 30 days after it was created, and Render allows one per workspace. [Render's free plan](https://render.com/docs/free)
- What the prototype does not cover is in [security and launch limits](SECURITY_AND_LIVE_LAUNCH.md).
