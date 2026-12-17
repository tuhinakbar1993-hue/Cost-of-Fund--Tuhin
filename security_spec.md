# Security Specification & Red-Team Threat Model

## 1. Data Invariants
1. Exclusive Super Administrator authority belongs solely to verified email `tuhinakbar1991@gmail.com` (`email_verified == true`).
2. Ordinary users can only create their own `/users/{userId}` document (`userId == request.auth.uid`) with `role == 'user'` and `status == 'pending'`.
3. Ordinary users can never elevate `role` to `'super_admin'`, never self-approve (`status` remains immutable by non-admins), and never list or read other users' PII documents.
4. Super Administrator can transition user `status` among `'pending' | 'approved' | 'declined' | 'removed'`, while non-admin users remain locked to `role == 'user'`.
5. `auditLogs/{logId}` is append-only by the Super Administrator and cannot be modified or deleted.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. Self-promotion on create: ordinary user creates `/users/{uid}` with `role: "super_admin"`. -> DENIED.
2. Self-approval on create: ordinary user creates `/users/{uid}` with `status: "approved"`. -> DENIED.
3. Self-approval on update: pending user updates `status: "approved"`. -> DENIED.
4. UID spoofing on create: user A creates `/users/userB` with `uid: "userB"`. -> DENIED.
5. Email spoofing: unverified token (`email_verified: false`) with `email: "tuhinakbar1991@gmail.com"` attempts admin list/update. -> DENIED.
6. Shadow field injection: user includes `isAdmin: true` in payload. -> DENIED (`keys().hasOnly(...)`).
7. PII scraping: ordinary approved user runs `list` on `/users`. -> DENIED.
8. Cross-user PII read: ordinary user runs `get` on `/users/otherUid`. -> DENIED.
9. Immutable field tampering: user modifies `createdAt` or `email` on update. -> DENIED.
10. Timestamp forgery: user passes client-chosen `createdAt` instead of `request.time`. -> DENIED.
11. Resource poisoning: user passes 1500-char string in `displayName` or `userId`. -> DENIED (`size()` & `isValidId()`).
12. Audit log tampering: ordinary user creates/reads `/auditLogs` or admin tries to update/delete an audit entry. -> DENIED.
