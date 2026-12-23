# AfterGlowAve

**Meet Me on the Ave** · **Created by Cha’Rue LLC**

Author: Dr. Chantell McDowell

## Branding and app-store preparation — December 17, 2026

- The existing AGA logo is displayed in the website headers with a consistent favicon/mobile icon, and the native SwiftUI preview now uses the same AGA mark and tagline across its screens.
- **Apple/Google agreements are NOT signed or accepted.** The authorized account holder must accept current legal terms and complete verified account/tax/banking information through the authenticated developer portals.
- [Apple + Google agreement preparation packet](submission/APPLE_GOOGLE_AGREEMENTS_PREP.md) · [Apple listing draft](submission/APP_STORE_LISTING_DRAFT.md) · [Google listing draft](submission/GOOGLE_PLAY_LISTING_DRAFT.md) · [Coming-soon advertising kit](submission/ADVERTISING_KIT.md).
- The current native iOS app is an iPhone/iPad **prototype**, and there is **no Android .aab** in this repo. Public store distribution and live subscription features remain subject to official reviews and implementation.

## Current features

[Private date and staging guide](DATE_NIGHT.md) · The full arcade at /play/arcade.html includes shared Chess, Backgammon and Tunk for two members. Approved video dates support shared city suggestions and reactions. The virtual gift bar is disabled by default.

This repository contains a responsive landing page, a searchable alphabetical sample city directory, an authenticated capacity-balanced room seat preview, an arcade with local tic-tac-toe and dice, and a **Node.js + SQLite account API**. Registration, sign-in, sign-out, saved favorite cities, and safety-report submission are implemented in source code.

Private 1:1 WebRTC member video-date **code is implemented** (invitation, mutual approval, camera/microphone controls, peer signaling, end call, report and block), but **production calls are not enabled or verified**. A verified Plus/VIP subscription, TURN relay, HTTPS, and real-device safety testing are required before public calling. See [VIDEO_DATE_SETUP.md](VIDEO_DATE_SETUP.md). Live multiplayer rooms, email verification, password recovery, moderation dashboard, and public app-store builds **are not implemented**. PayPal subscription **integration code** (checkout, provider verification, webhook validation, cancellation and outfit entitlements) has been added, but **live charging remains disabled until the merchant completes configuration, production safety requirements, and approval**. See [PAYPAL_SETUP.md](PAYPAL_SETUP.md). Do not sell unavailable video or contact-exchange features.


## November 29 UX and room-queue update

- **Accounts:** Log In and Join Now links appear throughout the main web pages. These lead to the working Node.js registration/sign-in form at `/account.html#register` and `/account.html#login`. Members can download a summary or delete their account at /account.html#privacy. Deletion removes identifying profile and login data, sessions, preferences, private tables and calls. Safety and billing records retain an internal reference. Email verification and password recovery remain open.
- **Subscription infrastructure:** Free has one server-saved outfit, Plus costs $5.99/month or $59.99/year and allows 10 server-saved outfits, and VIP costs $14.99/month with access to all available outfits. PayPal hosted checkout, plan verification, signed webhooks, membership state and cancellation are implemented, but checkout refuses requests without verified merchant settings and explicitly approved launch conditions. **No real payments have been connected or verified yet**. See [PAYPAL_SETUP.md](PAYPAL_SETUP.md).
- **Music:** The home page has an explicit opt-in reggae demo player; `/play/index.html` has a DJ player with volume and mute controls. Browsers block autoplay until the visitor taps/clicks Play. The Biggie / 2Pac / Nas / Jadakiss / Papoose artist items are links to external licensed discovery services, not recordings included in the app.
- **Straight Connections:** A self-selected heterosexual community page is available at `/play/index.html#straight` and via the room selector. Other identity communities remain available. The platform does not verify orientation.
- **Balanced room lobby:** `/rooms.html` lets signed-in adults select a city and community, join one of three evenly distributed lounges (four seats each), or enter a first-in-first-out queue when full. The backend reserves a seat automatically when one becomes available. The page polls every five seconds while open; abandoned seats expire automatically. **Seats are a preview only; live member chat and video rooms are NOT implemented.**
- **Live private video date:** `/video.html` and `/api/video/*` implement a separate two-person, consent-based WebRTC call with encrypted media transport. Unlike the demo portrait in `/play/index.html#video`, this connects two real signed-in members when properly configured. **Not a public launch until TURN, membership, domain, privacy, safety and manual cross-network checks pass.**

### Testing and launch limits

Run `npm run build`, `npm test`, and `npm run test:e2e` or inspect GitHub Actions for the latest commit. New tests cover waitlist promotion, room balancing, account navigation, membership pricing, and audio control presence. Verify music playback manually on Safari, iPhone, and Android and test GoDaddy deployment before claiming it is live. GoDaddy domain attachment, production database durability, user safety/moderation, cross-network live-video deployment verification, billing, and app-store distribution remain launch blockers.

## Deploy on GoDaddy

Use **[GODADDY_DEPLOYMENT.md](GODADDY_DEPLOYMENT.md)** to import this repository into GoDaddy Node.js Hosting, verify the preview, and point **afterglowave.com** to the app. A standard WordPress starter page does not run this Node.js backend.

## Run locally

Install Node.js 22.13 or newer (which includes `node:sqlite`), then:

```bash
npm start
```

Visit http://localhost:3000. **Use this URL, not a double-clicked `file://` page, for accounts and saved cities.** The backend creates its local database in `data/afterglow.sqlite`.

```bash
npm test
```

Tests are provided for health, page routes, account registration and sign-in, saved cities, safety reports, and sign-out. Tests create a temporary SQLite database. **These automated tests have been added but have not yet been executed against a running Node server in this session.** A static syntax check passed for all HTML scripts, the Node server and test script.

## Production checklist

Use a managed HTTPS host that supports long-running Node.js services and a persistent private data volume. A static GoDaddy website upload alone will not serve the account API. Configure:

```text
NODE_ENV=production
PUBLIC_ORIGIN=https://afterglowave.com
DATABASE_PATH=/private-volume/afterglow.sqlite
PORT=3000
```

Use the actual final domain and filesystem path from your host; do not copy the example path blindly. Put the Node service behind a properly configured HTTPS reverse proxy. Set up backups and restricted administrative access to stored safety reports. Review rate-limiting and abuse prevention for multi-instance deployments. Obtain an external security review before collecting real user data.

Additional production requirements: verified adult access/age safeguards, email verification, password reset, data export, privacy policy and terms, consent and blocking/reporting workflows, active moderation and escalation, payments with verified server-side webhooks, video service and permissions, end-to-end automated browser tests, and app-store compliance review.

## Files

- `index.html`: landing and navigation
- `cities.html`: alphabetical searchable location directory (illustrative locations)
- `arcade.html`: local games
- `account.html`: member portal and reports
- `server.cjs`: same-origin HTTP API with SQLite and salted password hashing
- `video.html`: private live video-date interface
- `play/video-date.js` and `play/video-date.css`: responsive WebRTC client and controls
- `video.cjs`: private invitation, approved signaling, temporary TURN credentials, block/report
- `VIDEO_DATE_SETUP.md`: production TURN and test-only pilot setup
- `test/api.test.cjs`: test cases
- `assets/aga-neon.webp`: logo

No payment credentials or production secrets belong in this public repository.
