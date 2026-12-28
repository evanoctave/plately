# EvoEat App Store resubmission

## Listing

**Subtitle**
Photo Food & Macro Tracker

Use screenshots that show the current app and avoid pricing claims, including references to free service or discounts. The 6.9-inch images are in [framed-6.9](../assets/store/screenshots/framed-6.9). Use the [13-inch iPad set](../assets/store/screenshots/raw-ipad-13) for the iPad listing.

Publish [the privacy policy](PRIVACY_POLICY.md) and enter its public URL in App Store Connect. Review the privacy questionnaire against the production build’s Supabase, RevenueCat, and optional AI-provider data flows.

[Apple screenshot requirements](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications) · [Apple app privacy details](https://developer.apple.com/app-store/app-privacy-details/)

## Build and verification

1. Confirm EAS production has the intended `SUPABASE_URL` and `SUPABASE_ANON_KEY`. Use an iOS build number higher than the last uploaded build.
2. Create a production iOS build and upload it to App Store Connect. On a fresh TestFlight install, verify the native camera prompt, denial and Settings recovery, and library access without camera permission.
3. Import a sample meal photo and exercise both the on-device route and a cloud scan with a valid key. Confirm a rejected key or network failure falls back to on-device analysis.
4. Confirm the demo account signs in. From Settings → Planning & coaching, open Fasting timer, Goal phases, Smart Coach, and Meal planner. This release ships without in-app purchases.
5. Select the verified build for App Review.

## Review notes draft

Tap **Snap a meal** to open the system camera permission request, or use the photo-library button beside it to select an existing photo. You can also open the barcode scanner from the Today tab.

Photo analysis runs on-device without an account or API key. If you optionally configure an OpenAI, Google Gemini, or Anthropic key, EvoEat asks whether to send each photo to that provider or analyze it on-device.

Fasting, goal phases, Smart Coach, and meal planning are directly available in **Settings → Planning & coaching**. This release has no subscriptions or in-app purchases.

To test account features, use the demo credentials in the App Review Information section. Choose **Already have an account? Sign in** from the welcome screen.
