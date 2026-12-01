# Deploy AfterGlowAve on GoDaddy Node.js Hosting

Author: Dr. Chantell McDowell

This is the **Node.js application**, not a WordPress theme. Do not upload `server.cjs` or the complete repository into a WordPress post, page, plugin, or theme folder.

## GoDaddy setup (recommended)

1. Sign in to [GoDaddy Node.js Hosting](https://www.godaddy.com/hosting/nodejs) with the account that owns **afterglowave.com**.
2. Select **Connect GitHub**. Authorize the GitHub connection if asked.
3. Choose repository **Drchantell/AfterGlowAve.com** (the original repository has not yet been renamed), branch **main**, and name the application **AfterGlowAve**.
4. Select **Import & Deploy** to create the GoDaddy-hosted private preview.
5. Check the preview URL before publishing. At a minimum test the homepage, **Explore Cities**, **Arcade**, **My Account**, and `/api/health`. The health endpoint should respond with `{"ok":true,"service":"AGA"}`.
6. Read the **Runtime Logs** for startup failures. This code requires **Node.js 22.13 or newer** because it uses Node's built-in SQLite module; the GoDaddy Node.js 22 runtime is suitable if its minor version meets that minimum.
7. When the preview is acceptable and you have a qualifying Web Hosting plan with an available app slot, select **Publish to Live**. Under app **Settings**, attach the already-owned **afterglowave.com** domain. If GoDaddy controls DNS, its Node.js Hosting flow can update the domain mapping. Verify HTTPS and both `afterglowave.com` and `www.afterglowave.com` as applicable.
8. After domain activation, reload the domain in an incognito browser and ensure it shows AfterGlowAve, **not** the starter WordPress blog. Only after verifying the new app is live should you retire the starter WordPress site.

For GoDaddy UI references:
- [Node.js Hosting information and requirements](https://www.godaddy.com/help/what-is-nodejs-hosting-42915)
- [Connect a GitHub-hosted Node.js app](https://www.godaddy.com/help/deploy-my-cursor-or-claude-app-with-nodejs-hosting-42908)
- [Upload a ZIP instead](https://www.godaddy.com/help/upload-my-ai-generated-app-to-nodejs-hosting-42987)

**Do not use GoDaddy Website Builder or Managed WordPress as the deployment destination for this Node server.** If your GoDaddy account shows only a domain registration or WordPress hosting, you may need a Web Hosting plan with an available Node.js app slot; the domain registration alone does not provide application hosting. Review any payment before buying.

## Application configuration

GoDaddy imports the root `package.json`, which specifies:
- `main: server.cjs`
- `npm run build`: checks the server script syntax
- `npm start`: launches the server
- `PORT`: automatically provided by the host
- Node.js 22.13+

For previews you may leave `PUBLIC_ORIGIN` unset. In production, if you configure it, use exactly:
```
NODE_ENV=production
PUBLIC_ORIGIN=https://afterglowave.com
```
GoDaddy may set `NODE_ENV` for you; do not override a host-provided `PORT` value. `PUBLIC_ORIGIN` is optional at boot so the private HTTPS preview can start before a custom domain exists. If it is set to a production domain during preview, cross-origin POST requests on the preview address will be blocked by the security check.

## Member data and launch safety

This project currently uses **local SQLite** at `data/afterglow.sqlite`, or at `DATABASE_PATH` if supplied. GoDaddy's Node.js Hosting docs do not establish that this exact private directory survives deployments, restarts and rebuilds. Before collecting real member registrations or safety reports:
- Confirm a **private persistent database** path/service on your actual GoDaddy app and its backup/restore procedure. **Never** put password hashes, tokens, safety reports, or the SQLite DB in a publicly served `public/assets` folder.
- Verify logins persist after a redeploy and restart without making the database web-accessible.
- Add email verification, account deletion, password recovery, moderation, privacy policy, terms, and appropriate age safeguards, then security-test the production deployment.

**Current scope:** landing page, interactive DJ and city search, multiple local arcade and club games, member accounts, server-synchronized city favorites, waitlist seating, safety-report submission and PayPal subscription **integration code**. **Not yet production-ready:** live member-to-member video, live multiplayer rooms, moderation tooling, account recovery/deletion, production data durability and verified PayPal live merchant configuration. Do not charge for unavailable features.

## If you prefer ZIP upload

Use GitHub **Code → Download ZIP** from `Drchantell/AfterGlowAve.com`, then unzip it. Create a new ZIP containing the **files at the root** (starting with `package.json`, `server.cjs`, `index.html`, `assets/`, `play/`), not the outer `AfterGoloAve-main/` folder. Exclude `.git`, `node_modules`, `.env`, logs, and database files. Upload using GoDaddy Node.js Hosting's **Upload ZIP** option.

## Common troubleshooting

- **WordPress "Hello world!"** means the domain still points at the starter WordPress installation; connect the domain to the published Node.js app instead.
- **GoDaddy missing entry point/build script:** Pull the latest `main` branch; these required fields are included.
- **Startup failure "Cannot find module node:sqlite":** Check the runtime is Node 22.13+.
- **`/api/health` not found or errors:** Check the server logs, selected branch, and startup command.
- **Accounts work in preview but not on the live domain:** Check the HTTPS origin, session cookies, data storage and application logs.
- **Domain still displays old website:** Confirm the app is published and the domain is attached to that app. Allow for DNS/cache refresh; confirm the correct GoDaddy product has the domain assignment.

## Validation

In a supported Node.js environment run `npm run build` and `npm test`. GitHub Actions also runs browser tests. Check [AGA checks](https://github.com/Drchantell/AfterGlowAve.com/actions) for the latest results before publishing.

## Deployment handoff — December 1, 2026

**User has approved deploying the latest tested website.** Deployment approval is **not** approval to activate real billing or delete an existing WordPress site.

The existing GoDaddy app was previously visible as **Apps → AfterglowAve → Settings → General** with a **Hosting plan → Attach to a plan** control and an eligible Node.js Web Hosting plan (10 Node.js app slots were shown available). **Use the existing app**; do not create a duplicate or buy hosting without explicit approval.

1. Confirm GitHub repository `Drchantell/AfterGlowAve.com`, branch `main`, is connected. The GitHub repo is now named `AfterGlowAve.com`; select `Drchantell/AfterGlowAve.com` in GoDaddy.
2. Check the latest GitHub Actions result: [AGA checks](https://github.com/Drchantell/AfterGlowAve.com/actions). Only deploy a **green** commit, not one with pending or failed tests.
3. Attach the existing GoDaddy app to the already-owned eligible hosting plan. Check the runtime uses Node.js 22.13+ and starts with `npm start` / `server.cjs`.
4. Keep `ENABLE_PAYPAL_SUBSCRIPTIONS=false` until the PayPal Business merchant connection and safety readiness are separately verified. **Never set `APPROVE_LIVE_BILLING=true` during a site-preview launch.** Do not put business secrets in GitHub.
5. Deploy GitHub `main` to the existing **preview**, verify `/api/health` responds, then test the regular homepage `/`, interactive DJ homepage `/play/`, city savings and account login, all eight arcade games, rooms queue, music Play/Mute/Volume and membership status.
6. Confirm HTTPS and a durable private database with backup/restore before creating real member accounts. Do not expose real user information during testing; use synthetic accounts.
7. After production readiness is reviewed, choose **Publish to Live** and connect `afterglowave.com` and `www.afterglowave.com` as supported. Verify both in a private/incognito browser, that the app and not default WordPress appears, that the stylesheet/audio load, and that `/api/health` returns OK.
8. Do **not** delete the WordPress starter site until the domain is confirmed to serve AfterGlowAve correctly and you have approval.

**This checklist is a handoff—not a claim that GoDaddy has been published.** The domain was not independently verifiable from the GitHub code environment. The first step requiring GoDaddy login must be completed in GoDaddy or a browser-capable Work session.

## GoDaddy release verification block

- GitHub source: **Drchantell/AfterGlowAve.com** · branch **main**. Do not use the outdated `AfterGoloAve` repository label.
- Do not promote a commit with failing or unfinished browser tests. Check GitHub Actions on the exact SHA intended for release.
- Deploy to the existing GoDaddy **preview first**, then visit `/api/health`, `/play/`, `/play/arcade.html`, `/account.html` and `/rooms.html`; check browser console and runtime logs.
- GoDaddy's publishing workflow may require selecting **Pull from GitHub**, checking the preview and then **Publish Now**. Do not delete the existing WordPress installation until routing is checked and authorized.
- Protect member data: configure `DATABASE_PATH` on a verified private persistent volume; **do not place private member databases under any publicly served assets folder**, even if generic GoDaddy help suggests public assets for ordinary persistent files.
- To publish a safe UI/demo only, do not open real member registration to the public until safety, account lifecycle, backups, and moderation are verified. Set `ENABLE_PAYPAL_SUBSCRIPTIONS=false`; live payments are not authorized for this push.
- After publish, confirm SSL/HTTPS and both apex/`www` domain URLs, then manually retest on iPhone Safari and Android Chrome. Record screenshots and health check results in the launch issue.

**Status:** Instructions only. No GoDaddy deployment has been triggered or verified by this document.

## Private live video deployment gate

AfterGlowAve now contains source code for two real consent-based WebRTC participants (`video.html`, `video.cjs`, `play/video-date.js`). It is **not evidence that real video is working on the public domain**.

- Preserve the existing GoDaddy Node.js app and deploy only a green GitHub `main` commit.
- HTTPS and production `PUBLIC_ORIGIN=https://afterglowave.com` are required for browser camera/microphone permission.
- For privacy and network reliability, configure a compatible TURN relay in the GoDaddy private environment (`VIDEO_TURN_URLS`, `VIDEO_TURN_SHARED_SECRET`). See [VIDEO_DATE_SETUP.md](VIDEO_DATE_SETUP.md). Production call setup is disabled without TURN.
- Real participant access requires freshly verified Plus or VIP PayPal status. Do not activate live charges until the merchant and safety requirements are satisfied.
- No public pilot bypass: `AGA_VIDEO_PILOT=true` only works when `NODE_ENV` is *not* production, for synthetic test accounts on a protected local/staging site.
- Ensure the single Node.js server process can retain ephemeral signaling messages during a call. Multi-instance serving requires a shared signaling store.
- Confirm `GET /api/health` responds and `GET /video.html` and `GET /play/video-date.js` return valid content. Confirm browser response `Permissions-Policy` allows camera and microphone on `/video.html`.
- Execute a real two-device, cross-network, live camera + audio call, including invite, host approval, mute, camera off, end call, block/report, and mobile Safari/Android Chrome.
- The paired game display is a local arcade iframe, **not yet synchronized multiplayer**.
- User age verification, moderation operations, legal/privacy rules, reporting review, security and database durability are still public-launch blockers.

**No GoDaddy publish or live domain verification was performed by committing this file.**
