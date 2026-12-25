# AfterGlowAve — PayPal Subscription Activation

**Implementation status:** PayPal gateway code is committed. Real charging is deliberately disabled until the owner configures merchant credentials, verifies the business, and approves production launch.

## Membership amounts (USD)

| Plan | Price | Environment variable |
|---|---:|---|
| Free | $0 | None |
| Plus Monthly | $5.99/month | PAYPAL_PLUS_MONTHLY_PLAN_ID |
| Plus Annual | $59.99/year | PAYPAL_PLUS_YEARLY_PLAN_ID |
| VIP Monthly | $14.99/month | PAYPAL_VIP_MONTHLY_PLAN_ID |

Charlotte pilot pricing: Plus remains $5.99 monthly and $59.99 annually; VIP is reduced to $14.99 monthly. Configure a new matching VIP plan before enabling checkout. Do not change the price of existing subscriptions automatically; if any old VIP subscriptions exist, reconcile and migrate them with member consent before cutover. The server rejects mismatched PayPal plans.

Server-backed saved-outfit allowances are implemented: Free 1, Plus 10, VIP all available outfits (currently 14). Two-person WebRTC video code exists and passed simulated-browser tests, but production calls are **not** verified or activated without TURN, real mobile/network tests, moderation, and eligible paid subscriptions. Mutual contact exchange and shared multiplayer are not yet implemented. **Do not advertise these missing or unverified features as active paid benefits.**

## Business setup

1. In your PayPal Business account, create an AfterGlowAve Memberships product and three ACTIVE recurring billing plans at the prices above (USD, monthly/yearly as appropriate, no trial, no setup fee or additional percentage tax adjustment).
2. Use the PayPal Developer Dashboard to create a REST app and obtain **sandbox** Client ID and Client Secret first.
3. Register a webhook for the same REST app to https://afterglowave.com/api/billing/webhook, **only once the GoDaddy domain and HTTPS are working**. Include subscription activated/cancelled/suspended/expired/payment failed and PAYMENT.SALE.COMPLETED, PAYMENT.SALE.REFUNDED and PAYMENT.SALE.REVERSED. Keep the webhook ID. It must correspond to the same live API application and intended domain.
4. Store the following in GoDaddy Node.js **environment variables**, never in GitHub or browser code:

    PAYPAL_MODE=sandbox
    PAYPAL_CLIENT_ID=(sandbox REST app client id)
    PAYPAL_CLIENT_SECRET=(sandbox REST app secret)
    PAYPAL_WEBHOOK_ID=(sandbox webhook id)
    PAYPAL_PLUS_MONTHLY_PLAN_ID=(sandbox monthly plus plan id)
    PAYPAL_PLUS_YEARLY_PLAN_ID=(sandbox annual plus plan id)
    PAYPAL_VIP_MONTHLY_PLAN_ID=(sandbox VIP monthly plan id)
    PUBLIC_ORIGIN=https://afterglowave.com
    ENABLE_PAYPAL_SUBSCRIPTIONS=true

These settings enable **sandbox** approval flows on a nonproduction staging app; sandbox money is fake. If GoDaddy forces NODE_ENV=production even for a restricted private preview, sandbox checkout stays disabled unless you set ALLOW_SANDBOX_CHECKOUT_ON_PRODUCTION=true **only on that access-restricted preview**, never on the public site. For live production after completion and approval, replace with live credentials/plan/webhook IDs, set PAYPAL_MODE=live and APPROVE_LIVE_BILLING=true. Production Node requires NODE_ENV=production, private durable database and HTTPS. Sandbox payment records are isolated and cannot grant privileges after switching to live mode.

## Confirm LIVE activation readiness without charging anyone

Once all production site, safety and PayPal prerequisites are satisfied, set the live environment variables **privately in GoDaddy**. Keep credentials out of source control and messages.

```text
NODE_ENV=production
PAYPAL_MODE=live
PAYPAL_CLIENT_ID=(live REST app client ID)
PAYPAL_CLIENT_SECRET=(live REST app secret)
PAYPAL_WEBHOOK_ID=(live webhook ID)
PAYPAL_PLUS_MONTHLY_PLAN_ID=(live $5.99/month plan)
PAYPAL_PLUS_YEARLY_PLAN_ID=(live $59.99/year plan)
PAYPAL_VIP_MONTHLY_PLAN_ID=(live $14.99/month plan)
PUBLIC_ORIGIN=https://afterglowave.com
ENABLE_PAYPAL_SUBSCRIPTIONS=true
APPROVE_LIVE_BILLING=true
```

Run `npm run check:paypal-live` in the **GoDaddy Node.js app environment**. This calls PayPal read-only to confirm credentials, each active plan's billing period/price, and the webhook URL and required events. It prints no credentials, creates no subscriptions, and charges nobody. Exit code 0 means the merchant configuration passed the checks; a failure means checkout should remain disabled. In live mode, the server also checks these conditions before creating any customer checkout.

**Only after** this check and an approved live test purchase/renewal/cancellation/refund review should public charging be opened. Never run an actual customer transaction using unverified business credentials or an untested deployment. The live toggles above are not an instruction to turn them on prematurely; they're the final, gated settings for a verified release.

## Required sandbox tests

- Log in with a test member account and select a paid plan.
- Verify exact plan price in PayPal, approve with a sandbox buyer.
- Return to My Account and click Verify PayPal status. Tier must remain Free until PayPal confirms ACTIVE status and a matching payment.
- Confirm one Free saved outfit, ten Plus outfits, and VIP can save every outfit available in the collection. Make sure browser localStorage cannot grant a paid tier.
- Verify checkout cancellation, subscription cancellation, refund handling, duplicate webhook replay, rejected webhook signature, mobile browsers and expired payment status.
- Check registration and account state after server restart and redeployment; verify persistent private backups and recovery.

## Before collecting real money

- Finish age safeguards, moderation, blocking, reporting, password reset, account deletion, policies, refund terms and customer support.
- Implement any paid video/contact/game benefits you intend to advertise; do not charge for unfinished features.
- Verify GoDaddy hosting, domain HTTPS, database durability, secure cookies and security review.
- For native app stores, use the applicable Apple/Google subscription rules rather than assuming website PayPal checkout satisfies in-app billing requirements.

## Technical files and endpoints

- billing.cjs: PayPal auth, plan price checking, subscription checkout, provider verification, signed webhooks, cancellation, entitlements.
- server.cjs: /api/billing/config, /api/billing/me, /api/billing/checkout, /api/billing/confirm, /api/billing/cancel, /api/billing/webhook and /api/looks.
- account.html: verified plan display, verification and cancellation.
- play/club.js: payment-gated subscription buttons, account saved outfits and server-authoritative plans.
- Tests: test/billing.test.cjs and test/api.test.cjs.

Docs: https://developer.paypal.com/api/subscriptions/v1/ and https://developer.paypal.com/api/webhooks/overview/
