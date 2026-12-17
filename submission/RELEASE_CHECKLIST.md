# AGA Submission and Release Checklist — November 2026

## Verified in GitHub source (not store approval)
- [x] Website uses AGA logo and app-icon links across eight main pages
- [x] Native iOS source now includes AGA brand, “Meet Me on the Ave”, and “Created by Cha’Rue LLC”
- [x] Prepared draft Apple/Google agreement handoff and honest coming-soon marketing copy
- [x] GitHub repository has native SwiftUI iOS prototype
- [x] GitHub simulator compilation completed successfully
- [x] Browser UI tests passed for separate web prototype
- [x] Web API tests passed

## iOS TestFlight prerequisites
- [ ] Confirm active Apple Developer Program membership and team
- [ ] Confirm availability of final bundle ID (currently `com.afterglowave.ios`)
- [ ] Produce approved 1024x1024 app icon, screenshots and product metadata
- [ ] Publish real support contact and privacy policy
- [ ] Review accessibility, privacy, age-rating and data handling
- [ ] Select proper Apple signing team and generate signed device archive
- [ ] Upload signed archive with Xcode / Transporter to App Store Connect
- [ ] Distribute internally via TestFlight and verify on real iPhones

## Full dating/social app release blockers
- [ ] Secure real member profiles and robust sign-in on iOS and Android
- [ ] Mutual invitations, both sides accept before any call
- [ ] Production WebRTC/managed video and connection lifecycle, consent, security, and abuse safeguards
- [ ] Real-time shared multiplayer games and reconnection flow
- [ ] Blocking, reports, filtering, responsive human moderation, safety contacts
- [ ] Account deletion directly inside each native app, plus data retention/deletion details
- [ ] Age safeguards, child-safety policy and actual eligibility enforcement
- [ ] Subscription purchase and restore flow, entitlement verification, cancellations and testing under storefront rules
- [ ] Production backend hosting, monitoring, backups and security review
- [ ] Updated app-store listings and screenshots showing only functioning features
- [ ] On-device QA and non-expiring Apple reviewer access to all relevant features

## Google Play (Android)
- [ ] Build native Android app / Android App Bundle (not present in current GitHub repo)
- [ ] Complete Play Console registration, app content, privacy and data safety forms
- [ ] Configure child-safety and minor-access controls as applicable
- [ ] Offer deletion in the app and through a public web page for account-based app
- [ ] Complete closed testing with 12 continuously opted-in testers for 14 days if the account falls under Google's new personal-account policy
- [ ] Pass production access application and submit an approved AAB

## Apple and Google developer agreements — legal sign-off required

- [x] Prepared company/project submission field packet in [APPLE_GOOGLE_AGREEMENTS_PREP.md](APPLE_GOOGLE_AGREEMENTS_PREP.md)
- [x] Updated [Apple listing draft](APP_STORE_LISTING_DRAFT.md) with Cha’Rue LLC and corrected tagline
- [x] Created [Google Play listing draft](GOOGLE_PLAY_LISTING_DRAFT.md) (not eligible for submission without Android build)
- [x] Created [coming-soon advertising kit](ADVERTISING_KIT.md) (no false App Store/Google Play availability claims)
- [ ] Confirm official legal name and entity standing for Cha’Rue LLC, D-U-N-S where required, and authorized platform account holder
- [ ] Apple Account Holder accepts current Developer Program / Paid Apps Agreements in App Store Connect; provides tax/banking information
- [ ] Google Play account holder accepts Developer Distribution Agreement and completes identity and payments profile verification
- [ ] Confirm privacy policy URL, app support contact, deletion request page, legal notice and rights to all app content
- [ ] Create real native signed releases and finish required app store testing, safety and billing compliance
- [ ] Receive approval before displaying official download badges or promising public availability

## Submission order
1. Verify Apple membership and TestFlight setup.
2. Build and sign a testable iOS release with actual production ownership.
3. Finish product and safeguarding requirements before public App Store review.
4. Build an Android app, complete its testing and then submit to Google Play.

Never upload Apple private keys, personal passwords, payment secrets or reviewer credentials to this **public** repository.
