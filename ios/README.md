# AfterGlowAve iOS Preview

This is a **native SwiftUI prototype**, intended for iOS Simulator testing. The AGA logo is bundled from `play/assets/aga-icon.png` for in-app welcome and navigation screens. The brand line is **“Meet Me on the Ave”**, with **“Created by Cha’Rue LLC”** attribution. This bundled image is **not yet proof of a 1024×1024 approved App Store app icon**. It currently includes a searchable alphabetical city directory, on-device saved favorites, tic-tac-toe, dice rolling, and a self-attested 18+ entry gate. It does **not** yet include video calling, live multiplayer, paid subscriptions, real identity/age verification, or cloud accounts.

## Build

This repository contains an XcodeGen specification in `project.yml`. On a Mac with Xcode 26 and XcodeGen installed:

```sh
xcodegen generate
xcodebuild -project AfterGlowAve.xcodeproj -scheme AfterGlowAve -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
```

Or open the **Build AGA iOS simulator** GitHub Actions workflow, select a successful run, and download the `AfterGlowAve-iOS-Simulator` artifact. This `.app` is for an Apple simulator only; it is **not** an App Store `.ipa` or a directly installable iPhone application.

## App Store release blockers

Before submitting to Apple, complete the service features promised to customers, privacy policy and data handling disclosures, substantive moderation and account safeguards for the social/dating category, true age verification where required, in-app purchase integration for digital memberships, app icons, launch assets, device tests, and signed device archives using your Apple Developer team. The example bundle identifier `com.afterglowave.ios` is provisional; confirm ownership and availability before creating the App Store Connect record.

**Do not commit signing certificates, private keys, or store credentials to this public repository.**

## Apple + Google legal agreement preparation

The native app has **not** been approved by Apple and the repo has **no Android app bundle** for Google Play. See [Apple/Google agreement handoff](../submission/APPLE_GOOGLE_AGREEMENTS_PREP.md), [Apple listing draft](../submission/APP_STORE_LISTING_DRAFT.md), [Google Play listing draft](../submission/GOOGLE_PLAY_LISTING_DRAFT.md) and the [coming-soon advertising kit](../submission/ADVERTISING_KIT.md). The authorized platform developer Account Holder must personally accept binding terms; GitHub commits do not sign agreements.
