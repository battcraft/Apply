# Security Specification — ZaZen Launchpad Tracker

## 1. Data Invariants
1. **Workspace Ownership**: A `WorkspaceProfile` at `/users/{userId}` can only be read, created, updated, or deleted when `request.auth.uid == userId` and `ownerId == request.auth.uid`.
2. **Application Isolation**: Every `AcceleratorApplication` at `/applications/{applicationId}` belongs strictly to `ownerId == request.auth.uid`. No user can read, list, create, update, or delete another user's application. Once `status == 'archived'`, updates are permanently locked.
3. **Master Gate on Subcollection Tasks**: Every `ApplicationChecklistItem` at `/applications/{applicationId}/tasks/{taskId}` must reference an existing parent `/applications/{applicationId}` whose `ownerId == request.auth.uid`, and `task.applicationId == applicationId`.
4. **Relational Integrity for Reminders & Documents**: Every `DeadlineReminder` (`/reminders/{reminderId}`) and `VaultDocument` (`/documents/{documentId}`) with a non-empty `applicationId` must point to an existing `/applications/{applicationId}` owned by `request.auth.uid`.
5. **Temporal & Identity Immutability**: `ownerId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
6. **Verified Email Mandate**: All write operations require `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Create**: Create `/applications/app1` with `ownerId: "victim-uid"` while authenticated as `"attacker-uid"`. -> `PERMISSION_DENIED`
2. **Shadow Field Injection**: Create `/applications/app1` including an undeclared `"isAdmin": true` shadow key. -> `PERMISSION_DENIED`
3. **Unverified Email Write**: Create `/applications/app1` with `request.auth.token.email_verified == false`. -> `PERMISSION_DENIED`
4. **Path ID Poisoning**: Create `/applications/invalid id with spaces!` or 200-char ID. -> `PERMISSION_DENIED`
5. **Client Timestamp Forgery**: Create `/applications/app1` with a backdated `createdAt` != `request.time`. -> `PERMISSION_DENIED`
6. **Value Poisoning / Oversized String**: Update `/applications/app1` with `submissionNotes` > 4000 chars. -> `PERMISSION_DENIED`
7. **Orphaned Subcollection Task**: Create `/applications/nonexistent/tasks/t1`. -> `PERMISSION_DENIED`
8. **Cross-Tenant Reminder Link**: Create `/reminders/r1` as User B referencing `applicationId` owned by User A. -> `PERMISSION_DENIED`
9. **Immutable Owner Tampering**: Update `/applications/app1` attempting to change `ownerId`. -> `PERMISSION_DENIED`
10. **Terminal Archived State Mutation**: Update `/applications/app1` when `existing().status == 'archived'`. -> `PERMISSION_DENIED`
11. **Blanket List Scraping**: `list` `/applications` without `where('ownerId', '==', uid)`. -> `PERMISSION_DENIED`
12. **Document Draft Overflow**: Create `/documents/d1` with `contentDraft` > 8000 chars or invalid `storageMode`. -> `PERMISSION_DENIED`
