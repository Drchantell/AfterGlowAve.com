# AfterGlowAve real one-to-one video dates

**Code status:** Private consent-based WebRTC audio/video, HTTP signaling, invitations, member verification, host approval, end/mute/camera controls, report/block APIs, and a responsive call page are implemented in source code. See `/video.html`, `/play/video-date.js`, and `/video.cjs`.

**IMPORTANT: Production live service is NOT activated simply by merging code.** Do not open public video dating until HTTPS, TURN, verified paid membership, platform moderation/age safeguards and device testing are complete. No public video call has been confirmed on `AfterGlowAve.com`.

## What members can do

1. Sign in as two **different adult member accounts**.
2. Host visits `/video.html` and creates a time-limited private invitation (20 minutes).
3. Host shares the link with a specific member. The guest logs in, opens the link, and clicks **Request to join**.
4. Host sees the requesting member's display name and explicitly clicks **Accept this person**; neither camera is on yet.
5. Both participants separately click **Turn on camera & microphone** and grant browser permissions. Only when both are ready does WebRTC exchange the offer/answer and ICE candidates.
6. Live audio/video appears on the split-screen call page. Participants can mute the microphone, disable the camera, play a local arcade game in the page, or end the call.
7. Either participant can **Block** or **Report** a member. Reports are stored in `video_reports` for platform moderation; no moderation dashboard is provided yet.

No stranger matchmaking, unconsented camera activation, server-side video recording, contact exchange or live multiplayer games are implemented. Peer connection information is ephemeral in-memory (not stored in SQLite). WebRTC uses DTLS-SRTP encryption for media transport, but do not claim full end-to-end security auditing is complete.

## Required TURN relay in production

Dating app members should not expose peer network addresses. The production integration enforces `iceTransportPolicy: relay` and requires TURN credentials to be configured. This supports reliable connection across restrictive networks and avoids direct candidate exchange as the preferred path.

Configure a TURN provider supporting coturn-style `use-auth-secret` / HMAC-SHA1 time-limited credentials and provide **secure environment settings** on the Node.js host:

```text
NODE_ENV=production
PUBLIC_ORIGIN=https://afterglowave.com
VIDEO_TURN_URLS=turns:turn.your-provider.example:5349,turn:turn.your-provider.example:3478?transport=udp
VIDEO_TURN_SHARED_SECRET=(your private TURN shared secret: 20+ characters)
```

Replace the example TURN hostnames with actual valid provider endpoints. Never put the TURN shared secret in a frontend file, GitHub, or messages. The backend issues temporary username/passwords after authentication and payment checks.

**Production eligibility:** A member needs an authenticated session and a server-verified **Plus or VIP** tier. With TURN missing, video creation and joining are disabled. The billing service must be configured and fully tested separately; PayPal approval is not equivalent to paid membership.

**Private development pilot only:** with `NODE_ENV=test` or development and `AGA_VIDEO_PILOT=true`, two test accounts can use local WebRTC with STUN fallback and no real payments. The pilot switch has no effect when `NODE_ENV=production`. Do not expose the test server to real dating users.

## Backend routes

| Route | Use |
|---|---|
| `GET /api/video/config` | Authenticated account eligibility, short-lived ICE/TURN configuration |
| `POST /api/video/create` | Create host-owned, expiring invitation |
| `POST /api/video/join` | Guest requests access with secret invite code |
| `GET /api/video/call?callId=...` | Check private session and mutual permission |
| `POST /api/video/accept` | Host explicitly accepts the waiting guest |
| `POST /api/video/ready` | Each participant reports their camera is ready |
| `POST /api/video/signal` | Server-restricted offer, answer and ICE exchange |
| `GET /api/video/events?callId=...&after=...` | Fetch short-lived signals for an approved participant |
| `POST /api/video/end` | End call and clear transient signals |
| `POST /api/video/block` | Block participant, end call |
| `POST /api/video/report` | Report and end call; report stored in private DB |

Signaling currently works within a **single Node.js server process**. If the hosting provider runs multiple instances, use a shared signaling service such as Redis/pub-sub rather than per-process memory. TURN bandwidth is a provider cost and requires monitoring, limits and abuse protection. Private member database storage, backups and moderation tooling are still needed.

## Tests and acceptance

- Run `npm test` for consent/auth/authentication, host approval, private signaling, report/block, and production paywall/TURN gates.
- Run `npm run test:e2e` for two Chromium contexts with synthetic cameras/microphones, invite acceptance, live remote streams, mute, stop, and call termination. CI enables pilot mode **only on its local test server**.
- Repeat manually with iPhone Safari, Android Chrome, desktop Safari/Chrome, cellular/Wi-Fi, denied permissions, tab interruptions and two different real networks **with TURN deployed**.
- Check GoDaddy HTTPS reverse proxy configuration, `Permissions-Policy`, CORS/origin controls, connection errors, private database durability and the moderation escalation process.
- Do not activate real billing or claim production-ready video until users can successfully complete a real cross-network call on the public domain.

References: https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Signaling_and_video_calling and https://webrtc.org/getting-started/peer-connections
