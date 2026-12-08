# Turning on Retest Premium

**Status (8 Dec 2026):** test mode is set up. Worker: https://retest-premium.adrian-chanchev.workers.dev.
Polar sandbox has the products and webhook, and Cloudflare has every setting except the Firebase key.

Everything here is free. Do it in **test mode (sandbox)** first. No real money moves.
Never paste keys or secrets into a chat. They only go into Cloudflare.

## 1. Firebase: make a key for the worker
1. Open console.firebase.google.com and pick the **retest** project.
2. Gear icon > **Project settings** > **Service accounts** tab.
3. Tap **Generate new private key**, then **Generate key**. A `.json` file downloads. Keep it private.
4. **Firestore Database** > **Rules**. Paste in the contents of `firestore.rules` from this repo and tap **Publish**.

## 2. Polar (sandbox.polar.sh): get the product IDs and a token
1. **Products**: open "Retest Premium", copy its **Product ID**. Do the same for "Retest Premium Yearly".
2. **Settings** > **Developers** (Access Tokens) > **New token**. Name it "Retest worker". Tick
   `checkouts:write` and `customer_sessions:write`. Copy the token.

## 3. Cloudflare: create the worker
1. Sign up free at dash.cloudflare.com (no card needed).
2. **Workers & Pages** > **Create** > **Create Worker** (Hello World). Name it `retest-premium` > **Deploy**.
3. **Edit code**. Delete everything, paste all of `premium-worker/worker.js`, then **Deploy**.
4. Copy the worker's address. It looks like `https://retest-premium.<your-name>.workers.dev`.
5. Worker > **Settings** > **Variables and Secrets** > add these:

| Name | Type | Value |
|---|---|---|
| POLAR_MODE | Text | `sandbox` |
| POLAR_PRODUCT_MONTHLY | Text | monthly Product ID |
| POLAR_PRODUCT_YEARLY | Text | yearly Product ID |
| POLAR_ACCESS_TOKEN | Secret | the Polar token |
| FIREBASE_SERVICE_ACCOUNT | Secret | the whole text inside the `.json` file |
| POLAR_WEBHOOK_SECRET | Secret | from step 4 below |

## 4. Polar: tell it where to send payments
1. Polar **Settings** > **Webhooks** > **Add endpoint**.
2. URL: your worker address + `/webhook`, for example `https://retest-premium.<your-name>.workers.dev/webhook`.
3. Format **Raw**. Tick all the `subscription.*` events.
4. Copy the **secret** it shows into Cloudflare as `POLAR_WEBHOOK_SECRET`.

## 5. Tell Claude the worker address
Only the address, which is not secret. Claude puts it in `sync.js` (`PREMIUM_URL`), and the
Premium buttons appear under Settings.

## 6. Test
Buy with card `4242 4242 4242 4242`, any future date and any CVC. Within a few seconds the Premium card
should show "Retest Premium ✓".

## Going live later
Do steps 2 to 4 again on polar.sh (the real site), which includes Polar's ID check and payout setup.
Then change `POLAR_MODE` to `live` and swap in the live IDs, token and secret.
