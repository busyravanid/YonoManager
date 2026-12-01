# YONO Manager — review and improvement notes

This archive is an improved copy of the supplied Grok workspace. The original archive is not modified.

## Changes made in this pass

- Fixed a search race condition: slow responses from an older search can no longer replace results for a newer query.
- Added a one-tap **Clear search & filters** action so the manager can quickly return to the dashboard.
- Added defensive handling for failed search requests so the interface does not remain stuck in a searching state.

## What the supplied project actually is

- React + TanStack Start web application / PWA workspace.
- It is **not** a native Kotlin Android project and does not currently produce a native APK.
- The notification screen currently records and displays in-app notifications. The source explicitly notes that Firebase background push is not connected.
- The current browser notification polling runs only while the app is visible. It must not be described as WhatsApp-like background push.
- The app uses PostgreSQL-compatible storage and server-side handlers; it is not an Express.js backend as originally requested.

## Required before production

1. Add a real Firebase Cloud Messaging integration for the chosen client target (Web Push for PWA, or Firebase Android SDK for a native Kotlin app). Configure credentials only on the server and add per-device FCM token registration, invalid-token cleanup, send results, and retry handling.
2. Move the bank-data encryption key out of the database into a managed secret/KMS. **Do not simply replace the current key**: existing encrypted account rows would become unreadable. Implement a tested key-rotation/migration procedure first and keep a verified backup.
3. Protect backup exports with client-side or server-side encryption and a user-held passphrase; the current export includes decrypted account numbers.
4. Add rate limits and stronger admin session controls to sensitive endpoints; log every account reveal and export.
5. Complete a production deployment review: HTTPS, database backups, restore test, secret rotation, dependency audit, and authorization tests.
6. If a native APK is required, create a separate Kotlin + Jetpack Compose Android project and connect it to the same authenticated backend. Do not treat the PWA as an APK.

## Safe-use boundary

This app should be used only for consent-based recordkeeping and legitimate account administration. It must not automate third-party bank onboarding, bypass eligibility checks, or coordinate repeated use of other people's bank accounts across financial apps. Do not store OTPs, PINs, CVVs, passwords, or other banking authentication secrets.

## Validation status

A full TypeScript/build test could not be completed in this environment because the dependency installation did not finish; the available `node_modules` was incomplete (`@types/node` and `vite/client` definitions were missing). Treat this archive as a source improvement, not a production-certified build.
