# AfterGlowAve — Apple + Google Play Agreement Preparation Packet

**Prepared:** December 17, 2026  
**Brand:** AfterGlowAve · **“Meet Me on the Ave”**  
**Proposed publisher / creator credit:** Cha’Rue LLC  
**Status:** **Prepared for account-holder review. NOT SIGNED, NOT FILED, NOT APPROVED.**

This is a **submission handoff and field checklist**, not a substitute for the binding legal contracts presented inside Apple's or Google's authenticated developer portals. Signing must be performed by an authorized person in the relevant platform account. No store credentials, D-U-N-S numbers, EINs, bank details or account passwords belong in this public repository.

## 1. App and publisher information — filled from the project

| Field | Prepared entry | Verification needed |
|---|---|---|
| Product / app name | AfterGlowAve | Confirm available in each store |
| Tagline | Meet Me on the Ave | Confirm in final listing |
| Intended creator attribution | Created by Cha’Rue LLC | Confirm legal registration spelling before using as *seller of record* |
| Legal publisher proposal | Cha’Rue LLC | Platform organization verification required |
| Primary market | United States, adults age 18+ | Set age ratings and actual distribution countries |
| Public website | https://afterglowave.com | **Not verified deployed or functional** |
| iOS bundle ID | `com.afterglowave.ios` | Provisional; reserve through Apple |
| Android application ID | **Pending** | No Android App Bundle/project exists in repository |
| Monetization model | Free tier + proposed paid membership | Native billing and approved live benefits remain incomplete |
| Apple / Google developer account | **Unknown** | Sign in / enroll as legal entity |
| Company legal address & contact | **Not supplied for public release** | Enter privately in developer portal |
| Support email, support URL, privacy URL, deletion URL | **Not supplied / not publicly verified** | Publish working, accurate pages before submission |

Important: **The current native iOS build is a SwiftUI city/favorites/Tic-Tac-Toe/dice prototype.** It is not the full web dating product. The Android release binary does not exist. Do not describe either as a publicly available dating/video subscription app.

## 2. Apple Developer Program — agreements requiring the Account Holder

Open [Apple Developer](https://developer.apple.com/programs/enroll/) and [App Store Connect](https://appstoreconnect.apple.com/).

- [ ] Confirm an active Apple Developer Program membership and that **Cha’Rue LLC**, if selected as an organization, is a legally registered entity with an eligible D‑U‑N‑S record and an authorized representative.
- [ ] The authorized **Account Holder** signs/accepts Apple's current Developer Program License Agreement and any amendments presented in their account.
- [ ] In App Store Connect **Business / Agreements**, the **Account Holder** accepts the **Paid Apps Agreement** if selling apps or subscriptions. Do not claim this is signed before the portal confirms it.
- [ ] Submit required **tax** and **banking** details directly in App Store Connect; confirm current agreement/banking/tax statuses are active. Never add bank or tax identifiers to GitHub.
- [ ] Register and verify the app record, ownership, bundle ID, company display name, App Store metadata, privacy answers, content/age rating, support contact, rights to app logo/music and reviewer access.
- [ ] Implement StoreKit/in-app purchase handling if the iOS app sells in-app digital subscriptions; a PayPal button on the website is not an automatic substitute.
- [ ] Build and sign a real iOS device/archive release; test the actual binary on real phones and use TestFlight before submitting for public App Review.
- [ ] If the final app includes account creation: provide in-app account deletion and publish an accurate privacy policy; implement safety reporting, blocking, user-content moderation, retention/deletion rules and appropriate age safeguards.
- [ ] **After** approval, use the correct App Store availability or pre-order badges under Apple's marketing rules. Do not advertise an unapproved store link as “Download on the App Store.”

Apple's signed contracts are **not generated or accepted by this packet**.

Official references:
- [Apple: Sign and update agreements](https://developer.apple.com/help/app-store-connect/manage-agreements/sign-and-update-agreements)
- [Apple: Organization enrollment](https://developer.apple.com/help/account/membership/program-enrollment)
- [Apple: Paid Apps Agreement and banking](https://developer.apple.com/help/app-store-connect/manage-agreements/sign-and-update-agreements)
- [Apple: Privacy, UGC, payments and account-deletion review](https://developer.apple.com/app-store/review/guidelines/)
- [Apple: App Store badges and pre-order rules](https://developer.apple.com/app-store/marketing/guidelines/)

## 3. Google Play — registration agreement and policy declarations

Open [Google Play Console](https://play.google.com/console/).

- [ ] Confirm whether the existing Play developer account belongs to Cha’Rue LLC (organization) or is an individual account. For an organization, supply the official verified business details in the console.
- [ ] The authorized developer reviews and **accepts Google's Developer Distribution Agreement** during account enrollment and any new terms/amendments shown in the Play Console.
- [ ] Complete identity, legal contact, developer profile and payment profile verification. Fill forms with the **verified actual business facts** — do not copy placeholders into legal forms.
- [ ] Build and sign an Android App Bundle (`.aab`) with an owned application ID, app signing, compatible SDK target, tested device support and a release-ready app.
- [ ] Configure the Store Listing, content rating, target audience (18+ where applicable), advertising/data-sharing disclosures, Data Safety form and publicly accessible privacy policy. Responses must describe the **actual Android app**.
- [ ] If accounts are creatable, provide account deletion within the app **and** a publicly reachable deletion-request page, and accurately disclose retained data/retention requirements.
- [ ] Implement Google Play Billing for in-app digital memberships unless an explicitly applicable, compliant exception or approved alternative billing program applies. Do not embed unrestricted web PayPal checkout for Play-billed digital access.
- [ ] Provide user reporting, blocking, content moderation, child-safety procedures and other obligations applicable to the app's social/dating functionality.
- [ ] If the account is a **personal** developer account created after November 13, 2023, meet Google's closed-test requirements (at least 12 testers continuously opted in for 14 days) before production access; confirm the account's actual requirements in Play Console.
- [ ] Submit the final `.aab` for testing and review. Only after release approval should marketing promise Google Play availability.

Google's legally binding agreement **cannot be signed or auto-accepted by a GitHub update**.

Official references:
- [Google: Get started / accept Developer Distribution Agreement](https://support.google.com/googleplay/android-developer/answer/6112435)
- [Google: Account verification](https://support.google.com/googleplay/android-developer/answer/10841920)
- [Google: Payments and subscriptions](https://support.google.com/googleplay/android-developer/answer/9858738)
- [Google: Data and account deletion](https://support.google.com/googleplay/android-developer/answer/13327111)
- [Google: Closed testing for new personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465)

## 4. Release declarations that are NOT safe to sign yet

These are feature or policy assertions that require evidence and implementation, **not boxes to check by assumption**:

- [ ] Production site/domain is live and secure and supports account deletion, recovery and real user data safeguards.
- [ ] Full dating/video safety operations exist: human moderation, reporting triage, block/unmatch, appeals and response times.
- [ ] Real age/identity safeguards are appropriate and tested; age checkbox alone is not age verification.
- [ ] Two-person real-device, cross-network calls pass on iOS and Android with private TURN relay.
- [ ] All audio, artists, graphics, fonts and trademarks appearing in store builds have documented rights/permissions.
- [ ] Native in-app digital purchases, cancellation, restore and platform billing compliance are verified.
- [ ] Public privacy policy, terms, support contact and account deletion pathway are reviewed and fully functional.
- [ ] App ratings, data collection and advertising declarations have been reviewed against the **final release binaries**.
- [ ] Apple signed release and Android `.aab` have been uploaded and reviewed.

Never represent these checklist items as accomplished until the relevant evidence is recorded.

## 5. Safe advertising now (before store approval)

**Allowed truthful positioning:** “AfterGlowAve — Meet Me on the Ave. Created by Cha’Rue LLC. A new city-inspired social and game-night experience for adults is in development. Coming soon.”

**Avoid until verified:** “Available on Apple App Store/Google Play,” “Download now,” “Store approved,” “Live dating membership available,” “Subscriptions activated,” or badges linked to non-existent listings. Only advertise services that are actually live and usable. Apple's official App Store badge can be used to market *real* availability or approved pre-order, according to its terms.

For ready-to-adapt launch messaging see [ADVERTISING_KIT.md](ADVERTISING_KIT.md).

## 6. Final account-owner completion record (fill privately)

- Apple Account Holder name/role: **TO CONFIRM**
- Apple agreement acceptance date: **NOT VERIFIED**
- Apple Paid Apps Agreement status: **NOT VERIFIED**
- Apple tax/banking complete: **NOT VERIFIED**
- Apple App ID/build/TestFlight release: **NOT VERIFIED**
- Google verified developer legal entity: **NOT VERIFIED**
- Google DDA accepted date: **NOT VERIFIED**
- Google Play payment profile/data safety/content rating: **NOT VERIFIED**
- Google Android app ID/`.aab`/testing: **NOT AVAILABLE IN SOURCE**
- Approved store listing URLs: **NONE VERIFIED**
- GoDaddy/AfterGlowAve.com production status: **NOT VERIFIED**

Once the Account Holder completes the portals, retain agreement confirmations and official receipts **privately**, not in this repository.
