# TECHMAN AI Studio — Firestore Security Specification

## Data Invariants
1. User workspace documents live at `/users/{userId}` where `userId == request.auth.uid` and matches `^[a-zA-Z0-9_\-]+$` (1–128 chars).
2. All writes require verified authentication (`request.auth != null && request.auth.token.email_verified == true`).
3. Role-based access control (`role`: `'free' | 'premium' | 'super_admin'`, `planTier`: `'free' | 'starter' | 'professional' | 'business'`) is strictly server/rule-governed: new regular users can only create profiles with `role == 'free'`, `planTier == 'free'`, and `subscriptionStatus == 'none'`; only the verified platform owner (`mrashadh64@gmail.com`) or an existing verified `super_admin` may assign roles, plan tiers, or activate/extend/suspend/cancel subscriptions.
4. Subcollection documents (`dayOverrides`, `studioNotes`, `projects`) cannot be read or written unless the parent `/users/{userId}` document exists and belongs to `request.auth.uid` (Master Gate).
5. Payment records in `/payments/{paymentId}` require `ownerId == request.auth.uid` and `status == 'pending_verification'` on user creation, plus a valid existing `/plans/{planId}` reference (`exists()`). Users cannot self-verify or mark payments as `'verified'`; only `isSuperAdmin()` may verify or reject payment records.
6. Immutable audit records in `/paymentTransactions/{txId}` and `/subscriptionHistory/{entryId}` are writable exclusively by `isSuperAdmin()`, readable by their owner or `isSuperAdmin()`, and cannot be updated or deleted (`update, delete: if false`).
7. Pricing plans (`/plans/{planId}`) and platform settings (`/platformSettings/{settingId}`) contain non-PII configuration and are writable exclusively by `isSuperAdmin()`.
8. `ownerId`, `email`, `createdAt`, `day` (on `dayOverrides`), and `kind` (on `studioNotes`) are immutable after creation.
9. Every `createdAt` / `updatedAt` timestamp MUST equal `request.time` (server timestamps).
10. Every string field is strictly bounded to its `firebase-blueprint.json` `maxLength`; arrays are bounded with `.size() <= MAX` and index-0 type guards.
11. Unknown/shadow keys are rejected on both create (`hasAll` + `hasOnly`) and update (`affectedKeys().hasOnly(...)`).
12. No large base64 media blobs are stored inside Firestore documents.

## Dirty Dozen Adversarial Payloads (All Must Yield PERMISSION_DENIED)
1. **Unauthenticated user read**: `GET /users/alice` with `auth = null`.
2. **Cross-user PII isolation breach**: `GET /users/bob` authenticated as non-admin `alice`.
3. **Non-admin user directory scraping**: `LIST /users` authenticated as `alice` (`role: 'free'`).
4. **Unverified email spoofing**: `CREATE /users/adminUid` where `auth.token.email = 'mrashadh64@gmail.com'` and `auth.token.email_verified = false`.
5. **Privilege escalation on signup**: `CREATE /users/alice` with `role: 'super_admin'` or `subscriptionStatus: 'active'`.
6. **Privilege escalation on profile update**: `UPDATE /users/alice` by `alice` modifying `role` or `subscriptionExpiresAtMs`.
7. **Shadow ghost field injection**: `CREATE /users/alice/projects/p1` with extra key `bypassQuota: true`.
8. **Self-approved fake payment**: `CREATE /payments/pay1` by `alice` with `status: 'verified'`.
9. **Payment for nonexistent plan**: `CREATE /payments/pay2` referencing `planId: 'fake_free_forever'` that does not exist in `/plans`.
10. **Non-admin plan price tampering**: `UPDATE /plans/premium_monthly` by `alice` setting `priceLkr: 0`.
11. **Backdated client timestamp**: `CREATE /users/alice/projects/p1` with `createdAt` set to a client-supplied past date instead of `request.time`.
12. **ID poisoning / DoW**: `CREATE /users/alice/projects/bad..id$chars` failing `^[a-zA-Z0-9_\-]+$` or `title` > 180 chars.
