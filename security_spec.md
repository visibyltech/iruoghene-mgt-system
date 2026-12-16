# Security Specification — Iruoghene Demonstration School SMIS

## 1. Data Invariants
1. **Master Authority**: Only the bootstrapped Super Admin (`usitakatelvin@gmail.com`, verified email) or UIDs explicitly listed in `/admins/{uid}` possess unrestricted institutional authority.
2. **Non-Self-Escalation**: Staff accounts in `/staff/{staffId}` cannot elevate their own `role`, `departmentId`, or `permissions` map. Initial staff onboarding via `/staff_invites/{email}` requires exact field parity between the invite record and the claimed `/staff/{uid}` profile.
3. **Classroom Isolation**: Teachers can only read or mutate student records, attendance, homework, and assessments for classes present in their `assignedClasses` list.
4. **Publication Gate**: Parents accessing via `/parent_portal_accounts/{parentUid}` from the separate public website can only view their own `linkedStudentIds`, and only `status == 'published'` assessments, `publishedToWebsite == true` announcements/calendar events/homework, and `parentVisible == true && status == 'authorised'` discipline records.
5. **Financial Integrity**: Only `bursar`, `admin`, or `super_admin` with `approve` permission may verify transactions (`status: 'verified'`) or mutate `paystackVerified`.
6. **Immutable Audit Trail**: `/audit_logs/{logId}` is append-only; updates and deletes are unconditionally denied, and `actorUid == request.auth.uid` plus `timestamp == request.time` are strictly enforced.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Student Read**: Anonymous client attempts `get /students/stu_01` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: User with `email: "usitakatelvin@gmail.com"` and `email_verified: false` attempts write to `/school_settings/main` -> `PERMISSION_DENIED`.
3. **Self-Assigned Super Admin**: Teacher attempts `create /admins/{uid}` -> `PERMISSION_DENIED`.
4. **Role Escalation Update**: Teacher updates `/staff/{uid}` with `role: "super_admin"` or `permissions.delete: true` -> `PERMISSION_DENIED`.
5. **Shadow Ghost Field**: Staff sends `{ ...validStudent, isVerifiedAdmin: true }` to `/students/stu_01` -> `PERMISSION_DENIED`.
6. **Cross-Class Teacher Tampering**: Teacher assigned to `primary_1a` attempts to mark attendance for `jss_1a` -> `PERMISSION_DENIED`.
7. **Unpublished Exam Result Scraping**: Parent queries `/assessments` where `status == 'draft'` -> `PERMISSION_DENIED`.
8. **Cross-Student Parent Peek**: Parent of `stu_01` attempts `get /students/stu_02` -> `PERMISSION_DENIED`.
9. **Bursar Bypass on Transaction**: Teacher attempts to update `/transactions/tx_01` to `status: 'verified'` -> `PERMISSION_DENIED`.
10. **Audit Log Tampering**: Even a staff member attempts `delete /audit_logs/log_01` or `update /audit_logs/log_01` -> `PERMISSION_DENIED`.
11. **Client Timestamp Forgery**: Staff creates `/audit_logs/log_02` with backdated `timestamp` != `request.time` -> `PERMISSION_DENIED`.
12. **ID Poisoning / Oversized String**: Attacker submits a 500-char document ID or 10KB string in `fullName` -> `PERMISSION_DENIED`.
