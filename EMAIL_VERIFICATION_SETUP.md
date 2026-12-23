# AfterGlowAve email verification — deployment setup

Use a verified sending identity such as **AfterGlowAve <verify@afterglowave.com>**. This is a recommended sender, not a provisioned mailbox.

1. Create or connect a Resend account and add the domain (a dedicated sending subdomain may also be used).
2. Add the exact DNS verification records shown in the provider dashboard using GoDaddy's DNS manager. Do not remove existing mail or website records; review any conflicting SPF/MX/TXT/CNAME records before changing them. Verify domain ownership in the provider dashboard.
3. Create a sending-only API key limited to the verified domain. Store it in the GoDaddy app's private Secrets/environment configuration; never put the key in source, a ZIP, or public chat.
4. Set `RESEND_API_KEY`, `VERIFICATION_EMAIL_FROM` (e.g. `AfterGlowAve <verify@afterglowave.com>`), and `PUBLIC_ORIGIN=https://afterglowave.com`. Confirm the origin exactly matches the production domain.
5. Back up the database and confirm persistent storage. Deploy to preview and test permission boundaries with an authorized test account and inbox. Once configured, members whose email is not verified can access their account and request a new link, but member lounges, private games, video calls and checkout require a verified email.
6. Verify actual inbox delivery and open the emailed link: it displays a confirmation page with a deliberate Verify my email button. Links are single-use, expire after 24 hours, are stored only as hashes, and can be resent after a minute. A successful verification does not automatically sign an unauthenticated visitor in.
7. Confirm that the welcome message, login feedback, sign-out, invalid token, expiration, resend, and access controls work. Verify both desktop and mobile. Do not collect payment or claim delivery until this production test is complete.

Without a verified sender and provider secret, signup and account access stay available; the site explicitly reports that verification email delivery is unavailable and makes no claim that an email was sent. Automated tests simulate delivery, not real inbox receipt.
