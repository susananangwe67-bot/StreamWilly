# StreamWilly Firestore Security Spec (Phase 0)

## Data Invariants
1. **Default-Deny Baseline**: Every unmapped Firestore path denies `read` and `write`.
2. **Verified Identity Ownership**: Creating `comments`, `likes`, `subscriptions`, `feedback`, or `requests` requires `request.auth != null`, `request.auth.token.email_verified == true`, and `incoming().userId == request.auth.uid`.
3. **Strict Shape & Size Bounds**: Every document enforces `hasAll` + `hasOnly` key allowlists, regex `^[a-zA-Z0-9_-]+$` ID checks, string `.size()` bounds matching `firebase-blueprint.json`, and `createdAt == request.time`.
4. **No Blanket List Scraping**: `comments` lists require `resource.data.visibility == 'public'`; `likes`, `subscriptions`, `feedback`, and `requests` lists require `resource.data.userId == request.auth.uid || isAdmin()`.
5. **Terminal State Locking**: Once `feedback.status == 'reviewed'` or `requests.status == 'fulfilled'`, only `isAdmin()` can mutate them.

## Dirty Dozen Payloads (Must All Be Rejected)
1. Unauthenticated write to `/comments/c1`.
2. Unverified email user creating `/comments/c1` (`email_verified: false`).
3. Identity spoofing: `userId: "victim-uid"` when `request.auth.uid == "attacker-uid"`.
4. Shadow field injection (`isAdmin: true`) in `/feedback/f1`.
5. Oversized ID path poisoning (`1500`-char `{commentId}`).
6. Oversized `text` (`> 500` chars) in `/comments/c1`.
7. Client-forged `createdAt` timestamp not equal to `request.time`.
8. Non-owner reading another user's `/feedback/{id}`.
9. Non-admin marking `/requests/{id}` `status: "fulfilled"`.
10. Blanket `list` query on `/feedback` without owner or admin privilege.
11. Mutating immutable `userId` or `createdAt` during update.
12. Deleting another user's `/likes/{likeId}` record.
