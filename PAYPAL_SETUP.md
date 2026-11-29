# AfterGlowAve — PayPal Subscription Activation

**Implementation status:** PayPal gateway code is committed. Real charging is deliberately disabled until the owner configures merchant credentials, verifies the business, and approves production launch.

## Membership amounts (USD)

| Plan | Price | Environment variable |
|---|---:|---|
| Free | $0 | None |
| Plus Monthly | $5.99/month | PAYPAL_PLUS_MONTHLY_PLAN_ID |
| Plus Annual | $59.99/year | PAYPAL_PLUS_YEARLY_PLAN_ID |
| VIP Monthly | $44.99/month | PAYPAL_VIP_MONTHLY_PLAN_ID |

Only the server-backed saved-outfit allowance is currently implemented: Free 1, Plus 10, VIP all available outfits (currently 14). Real paid video, mutual contact exchange, and multiplayer rooms are not yet implemented and must not be advertised as active benefits.

## Business setup

1. In your PayPal Business account, create an AfterGlowAve Memberships product and three ACTIVE recurring billing plans at the prices above (USD, monthly/yearly as appropriate, no trial, no setup fee or additional percentage tax adjustment).
2. Use the PayPal Developer Dashboard to create a REST app and obtain **sandbox** Client ID and Client Secret first.
3. Register a webhook for the same REST app to https://afterglowave.com/api/billing/webhook, **only once the GoDaddy domain and HTTPS are working**. Subscribe to subscription activation, cancellation, suspension, expiration, payment failures, payment sale completed and refunded events. Keep the resulting webhook ID.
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
