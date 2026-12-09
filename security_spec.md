# Security Specification (Payload-First Security TDD)

## 1. Data Invariants
1. **Self-Assigned Role Prevention**: A non-admin user creating their own `/users/{userId}` profile MUST only be allowed `role: "student"` and `accessStatus: "none"`. Only an existing admin (or the bootstrapped verified admin `suryamanijamarkatel@gmail.com`) can assign `admin` or `instructor` roles or set `accessStatus: "approved"`.
2. **PII Isolation**: User email and phone reside in `/users/{userId}/private/info` and `/payments/{paymentId}`, strictly readable only by `isOwner(userId)` or `isAdmin()`.
3. **Sequential & Paid Video Access**: `/lessonMedia/{lessonId}` contains the protected `videoUrl` and `studyNotes`. A student can only read `/lessonMedia/{lessonId}` if `lessons/{lessonId}.isFreePreview == true` OR the student's `/users/{uid}.accessStatus == "approved"` AND `order <= completedLessonIds.size() + 1`. Unapproved students cannot `list` `/lessonMedia`.
4. **Payment Integrity & Terminal Approval**: Students can only create `/payments/{paymentId}` with `userId == request.auth.uid`, `status == "pending"`, `reviewedBy == ""`, and server `request.time` timestamps. Students cannot update `payments` to `"approved"`. Only `isAdmin()` can transition payment `status` to `"approved"` or `"rejected"`.
5. **Immutable Audit & Ownership Fields**: `uid`, `userId`, `createdAt`, and `order` are immutable after document creation.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation on Signup**: Student writes `/users/stu1` with `{ role: "admin", accessStatus: "approved" }` -> `PERMISSION_DENIED`.
2. **Self-Approval Update**: Student updates `/users/stu1` setting `{ accessStatus: "approved" }` -> `PERMISSION_DENIED`.
3. **Role Tampering Update**: Student updates `/users/stu1` setting `{ role: "instructor" }` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Student creates `/payments/pay1` with extra ghost field `{ isVerified: true }` -> `PERMISSION_DENIED`.
5. **Pre-Approved Payment Forgery**: Student creates `/payments/pay2` with `{ status: "approved", reviewedBy: "admin" }` -> `PERMISSION_DENIED`.
6. **Student Approving Own Payment**: Student updates `/payments/pay1` changing `{ status: "approved" }` -> `PERMISSION_DENIED`.
7. **PII Snooping**: Student A reads `/users/stuB/private/info` -> `PERMISSION_DENIED`.
8. **Cross-User Payment Listing**: Student A lists `/payments` without filtering `userId == stuA` -> `PERMISSION_DENIED`.
9. **Unpaid Video Scraping (Get)**: Unapproved student reads `/lessonMedia/lesson-02` -> `PERMISSION_DENIED`.
10. **Sequential Skip Attempt**: Approved student with 0 completed lessons reads `/lessonMedia/lesson-05` -> `PERMISSION_DENIED`.
11. **ID Poisoning / Oversized Payload**: Attacker writes `/payments/invalid$id_too_long...` or 1MB `remarks` string -> `PERMISSION_DENIED`.
12. **Unverified Email Spoof**: User with `email: "suryamanijamarkatel@gmail.com"` and `email_verified: false` attempts admin write -> `PERMISSION_DENIED`.
