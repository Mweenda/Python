# Security Specification — Vipera Grid Cloud Progress

## 1. Data Invariants
1. Every document in `/playerProgress/{userId}` belongs strictly to the authenticated, verified user whose UID equals `{userId}` and `data.ownerId`.
2. No PII (`email`, `phone`, `address`) is stored in Firestore.
3. All numeric score and fruit counters are non-negative integers strictly bounded (`bestScore*`, fruit counts: `0..1000000`; `gamesPlayed`: `0..100000`).
4. `preferredTheme` is strictly constrained to `'grass'` or `'wood'`.
5. `ownerId` and `createdAt` are immutable after document creation; `createdAt` and `updatedAt` must equal `request.time`.
6. Collection `list` queries are disabled completely (`allow list: if false;`).
7. Unauthenticated requests, unverified email tokens, cross-user reads/writes, and unknown shadow fields are denied.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read/write**: Reading or writing `/playerProgress/userA` without auth token.
2. **Unverified email token**: Writing `/playerProgress/userA` with `email_verified: false`.
3. **Cross-user get**: `userB` calling `get` on `/playerProgress/userA`.
4. **Collection scraping**: Any user calling `list` on `/playerProgress`.
5. **Identity spoofing**: `userA` creating `/playerProgress/userA` with `ownerId: "userB"`.
6. **ID poisoning**: Creating `/playerProgress/` with a 200-char or invalid-char document ID (`bad$id`).
7. **Shadow field injection**: Creating/updating with an extra field `{ role: "admin" }` or `{ isVerified: true }`.
8. **Score value poisoning**: Setting `bestScore16: 999999999` or negative `-50` or string `"100"`.
9. **Theme enum injection**: Setting `preferredTheme: "neon_hack"`.
10. **Immutable field tampering**: Updating `ownerId` or `createdAt` after creation.
11. **Client timestamp forgery**: Supplying a past/future `createdAt` or `updatedAt` not equal to `request.time`.
12. **DisplayName exhaustion**: Injecting a 500-character string into `displayName`.

## 3. Master Source of Truth & Rules Audit
- `/playerProgress/{userId}` is the sole collection.
- `allow get`: requires verified signed-in owner + valid ID.
- `allow list`: denied (`false`).
- `allow create`: requires verified signed-in owner + valid ID + strict `isValidPlayerProgress` (`hasAll` + `hasOnly` + bounds + `request.time`).
- `allow update`: begins with `isValidPlayerProgress(incoming())` + immutable `ownerId`/`createdAt` + `updatedAt == request.time` + explicit action `affectedKeys().hasOnly(...)` branches (saving run progress or switching board theme).
- `allow delete`: requires verified signed-in owner + valid ID (lets users remove their own saved progress if desired).
