# Meet Me on the Ave
## Charlotte pilot • December 31, 2026

**Release status — staging candidate.** No store approval, confirmed production calls or permission to take money. Public marketing should invite people to a waitlist until verified. Keep event material and audiences separate from youth programming.

### The first date

1. Two adults sign in separately. In Video Date one shares a private invitation, the other requests access and the host approves. Each starts their own media.
2. Either person suggests a city and a scenic stop, lounge or arcade. The other accepts or passes. The host can also withdraw a suggestion they made. Share a question, react or propose another stop.
3. Both open Play together. The host picks Chess, Tunk or Backgammon and the guest joins. Finish a round, request a mutual rematch or end the table. Other games remain local. Private nonvideo games use a separate code.
4. The Violet Hour offers optional digital gifts. No gifting is required for attention, consent, a rematch or a call. No real drinks, member payouts or redemption. End, block and report remain available on the call page.

### Release checks

- Use Node 22.13+ or 24, npm ci, npm run build, npm test, npm run test:e2e. Start with npm start. Run a single server process for in-memory WebRTC signaling. Back up SQLite first. Mount a durable private volume, set PUBLIC_ORIGIN and use HTTPS. Confirm the configured origin, secure cookies, restart persistence and /api/health. Revert to the prior commit if needed. Preserve order records.
- Follow VIDEO_DATE_SETUP.md. Use a production TURN service and eligible accounts. Never enable the test pilot flag on a public host. Check iPhone Safari on cellular against Android Chrome on Wi-Fi, then reverse host roles. Verify both directions of sound and motion, reconnection, consent, mute, end, block, report, closed tables and expired links. Test two concurrent calls for isolation.
- Run a separate sandbox merchant test before considering web payments. Set PAYPAL_MODE=sandbox, PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_MERCHANT_ID, HTTPS PUBLIC_ORIGIN and ENABLE_VIRTUAL_BAR=true in private staging. No credentials in source. Verify merchant receipt, cancellation, duplicate callbacks, interrupted checkout, refunds and dispute handling. Reconcile captured orders with PayPal. The gift flow still needs automated reconciliation, refunds and operational support. Leave APPROVE_LIVE_GIFTS unset. Existing live subscription gates also apply.
- Before opening to the public verify adult safeguards, privacy and retention, account recovery and deletion, published safety contacts, filtering and staffed report handling. Confirm both store accounts, signing, platform billing and reviewer credentials. The web feature is not bundled into the existing iOS prototype. Android needs an installable build. Do not promise store availability.
