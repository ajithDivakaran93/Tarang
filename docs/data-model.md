# Data model direction

This records boundaries, not a final Firestore schema. Collection names, paths, fields, retention and denormalization are TBD.

## Global

- **User identity:** persistent Firebase Auth identity across editions; mobile is primary and email secondary. Phase 1A stores claimed accounts at `users/{uid}`, where the document ID is the Firebase Auth UID.
- **Company Master:** canonical company independent of festival editions.

### `editions/{editionId}`

```text
id: string
name: string
code: string (stable, URL-safe)
seasonLabel: string | null
status: DRAFT | CONFIGURATION | REGISTRATION_OPEN | REGISTRATION_CLOSED |
        LIVE | RESULT_FINALIZATION | COMPLETED | ARCHIVED
startDate: Timestamp | null
endDate: Timestamp | null
registrationOpenAt: Timestamp | null
registrationCloseAt: Timestamp | null
isPublic: boolean
isFeatured: boolean
branding: { title, subtitle, logoUrl }
featureFlags: { companyPortal, submissions, whatsapp, certificates, publicLeaderboard, qr }
createdAt: Timestamp
updatedAt: Timestamp
```

Each edition is an independent first-class record. Dates do not automatically change status. Operational records are not embedded in this document, and there is no mutable singleton “current festival.” The code is immutable after creation in Phase 1B. Future edition cloning behavior is TBD.

### `companies/{companyId}`

```text
id: string
name: string
normalizedName: string
shortName: string | null
status: ACTIVE | INACTIVE
website: string | null
createdAt: Timestamp
updatedAt: Timestamp
```

Company Master is global: it has no `editionId`, HR users, portal approval, payment data, or participant membership. Company names are normalized by trimming, lowercasing and collapsing repeated whitespace. The Phase 1B service performs exact normalized duplicate checks before create/update. A future trusted-backend uniqueness mechanism is required to eliminate the remaining concurrent-write race; fuzzy matching is intentionally not used.

### `users/{uid}`

```text
uid: string
mobileE164: string
mobileVerified: true
fullName: string | null
email: string | null
status: ACTIVE | SUSPENDED | DEACTIVATED
profileCompleted: boolean
createdAt: Timestamp
updatedAt: Timestamp
```

The initial record is created only after Firebase Phone Authentication supplies a verified `phoneNumber`. It contains no edition ID, Tarang ID, company, registration, role, or payment data. Profile completion changes only `fullName`, optional `email`, `profileCompleted`, and `updatedAt`; `createdAt` is preserved.

### Future provisional identities

HR-created provisional users are not implemented. A future trusted-backend claim/merge process must reconcile provisional contact data with a Firebase-authenticated UID. Architectural recommendation: keep unclaimed provisional records in a separate namespace or use backend-maintained claim references rather than assigning them fake Auth UIDs in `users/{uid}`. The final matching, conflict, consent, and merge rules remain TBD.

## Edition-scoped

- **Edition:** configuration and lifecycle for one occurrence. The edition document itself is global configuration; records owned by an edition carry `editionId` explicitly.
- **Edition membership:** links a global user to an edition and holds its configured Tarang ID and historical company association.
- **Company participation:** links Company Master to an edition and holds verification/participation state.
- **Event configuration:** edition-owned prize positions and points.
- **Registration/entry:** edition/event participation; group entries contain participant references without mandatory team names.
- **Operational verification:** event-wise verification and chest-number allocation.
- **Result:** authorized final entry from paper judging, anonymized where applicable.

Every edition-scoped document contains `editionId`, even if nested below an edition path.

### `editions/{editionId}/memberships/{uid}`

```text
editionId: string
userId: string
tarangId: string
companyId: string
companyNameSnapshot: string
createdAt: Timestamp
updatedAt: Timestamp
```

The membership document ID is the Firebase Auth UID. The stored `userId` matches that document ID, and the stored `editionId` matches the edition path. This structurally permits one successful membership per user per edition. Membership has no pending/rejected/withdrawn lifecycle. Phase 1C.2A creates it only through the trusted `joinEdition` backend transaction after validating an existing active Company Master selection.

`editionId`, `userId` and `companyId` are constrained to 1-128 non-whitespace, non-slash characters. `tarangId` is non-empty and at most 80 characters. `companyNameSnapshot` is non-empty and at most 120 characters. The snapshot records the Company Master name at membership creation and is not rewritten automatically after a company rename or deactivation. Participants cannot change membership company in Phase 1C.

All membership client writes are denied in Phase 1C.1. No membership fields are added to `users/{uid}`.

### `editions/{editionId}/companyRequests/{requestId}`

```text
editionId: string
userId: string
requestedName: string
normalizedRequestedName: string
status: PENDING | APPROVED | REJECTED | WITHDRAWN
resolutionDecision: APPROVE_EXISTING | APPROVE_NEW | REJECT | WITHDRAW | null
resolvedCompanyId: string | null
createdAt: Timestamp
updatedAt: Timestamp
resolvedAt: Timestamp | null
resolvedByUid: string | null
```

Requested names are non-empty and at most 120 characters. They are normalized using the Company Master rule: trim, lowercase and collapse repeated whitespace. Normalization supports deterministic comparison but is not a uniqueness guarantee.

`PENDING` requests have null resolution fields. `APPROVED`, `REJECTED` and `WITHDRAWN` are terminal and record immutable `resolutionDecision`, `resolvedAt` and acting `resolvedByUid`; only `APPROVED` records a `resolvedCompanyId`. Allowed transitions are `PENDING -> APPROVED`, `PENDING -> REJECTED` and `PENDING -> WITHDRAWN`. Legacy withdrawn records created before `resolutionDecision` remain readable with a null decision; new terminal writes always record it.

Historical terminal requests remain stored. Phase 1C.2B.1 enforces one active `PENDING` request per user/edition using the backend-only deterministic reservation path `editions/{editionId}/companyRequestReservations/{uid}`. The reservation points to the active request and is released atomically when its owner withdraws that request; it is not a user-visible source of history.

An Other-company request does not create membership or issue a Tarang ID while pending. Phase 1C.2B.2's trusted `resolveCompanyRequest` maps approval to an existing active company or creates a new active Company Master, then allocates the membership and Tarang ID in the same transaction. Rejection records history and releases the pending reservation without company, membership or allocator writes.

### `editions/{editionId}/settings/participantIdentity`

```text
editionId: string
prefix: string
sequencePadding: number
startingSequence: number
createdAt: Timestamp
updatedAt: Timestamp
```

The approved format concept is `{prefix}-{zeroPaddedSequence}`. Prefix is explicitly configured, never derived from year, edition name or edition code. Phase 1C.1 constrains it to 2-24 uppercase ASCII letters/numbers. Padding is an integer from 1-12. Starting sequence is a positive safe integer that initially fits the padding; the default contract value is `1`.

Issued Tarang IDs are immutable, unique within their edition and never reused. Gaps are acceptable. Policy changes never rewrite issued IDs. Once allocation begins, `startingSequence` no longer resets or advances the allocator. Prefix and padding changes affect only later IDs while the numeric sequence remains monotonic; returning to an earlier prefix or padding cannot reuse an earlier sequence. A padding reduction that cannot represent `nextSequence` fails closed. Phase 1C.2A reads this policy but does not provide a policy-configuration workflow.

### Backend-only support documents

`editions/{editionId}/internal/tarangIdAllocator` stores (`editionId`, `nextSequence`, `updatedAt`). `nextSequence` is the next number that may be issued. If the document is absent for a genuinely unused edition, `joinEdition` issues `startingSequence` and atomically stores `startingSequence + 1`. If memberships already exist while the allocator is missing, joining fails closed rather than risking reuse. An existing allocator is authoritative and is never reset from later policy changes.

Allocator update and membership creation occur in one Firestore transaction through the shared trusted allocation helper. A committed transaction permanently consumes its sequence even if trusted operations later remove a membership; normal membership deletion is not implemented. An aborted transaction does not issue or consume a number. Firestore transaction retries serialize direct joins and approvals against the same allocator, producing unique edition-scoped IDs. When `nextSequence` no longer fits `sequencePadding`, allocation fails closed rather than expanding the configured format.

`editions/{editionId}/companyRequestReservations/{uid}` contains:

```text
editionId: string
userId: string
requestId: string
normalizedRequestedName: string
status: PENDING
createdAt: Timestamp
```

The deterministic document is a backend-only concurrency lock, not history. Its path UID and stored `userId` must match; its `editionId` must match the edition path; and it must correspond exactly to one valid `PENDING` request with the same normalized name. Submission creates the request and reservation in one transaction. Withdrawal updates the request to `WITHDRAWN` and deletes only its matching reservation in one transaction. Missing, malformed, orphaned, conflicting or duplicate pending state fails closed and requires a later audited recovery/migration procedure; the callables never silently repair or overwrite it.

Both backend-support paths are inaccessible to all client SDK callers, including admins. Phase 1C.2B.1 checks pending state with an edition-scoped query filtered by `userId == uid` and `status == PENDING`, capped at two results so duplicate state can be detected without reading terminal history. Firestore can merge the automatic single-field indexes for these equality filters, so no composite index is added. Company Master matching remains an equality query on `normalizedName`.

`companyNameReservations/{sha256(normalizedName)}` contains:

```text
normalizedName: string
companyId: string
createdAt: Timestamp
updatedAt: Timestamp
```

This global backend-only document is the serialization point for canonical Company Master names. The SHA-256 hex key is path-safe and collision-resistant; storing and verifying the full normalized value makes a mismatch fail closed. Inactive companies retain ownership. A rename creates/claims the target and releases the old reservation in the same transaction, allowing the old name to be reused only after commit. Existing unreserved companies are backfilled only when a bounded exact-name query proves exactly one owner. Existing duplicates are not repaired automatically.

Phase 1C.1 itself required no index. Module B adds one collection-group single-field override for `eventRegistrations.expiresAt`, used only by its bounded trusted expiry worker. Module C adds the equivalent `companyBatches.expiresAt` collection-group override. Drafts store a null deadline, preventing stale review-only drafts from starving the bounded company-hold expiry query. Future reporting indexes must be added only with their implementing queries.

## Participant event registrations

`editions/{editionId}/eventRegistrations/{registrationId}` stores the authoritative entry with explicit edition/event references, immutable event and company snapshots, entry type, participant UID/Tarang-ID lists, confirmed/pending members, initiator, origin, trusted amount/currency, payment responsibility and order correlation, registration/payment state, expiry and audit timestamps. Registration data is never copied into global user or membership documents.

Backend-only support lives in the edition's `eventRegistrationCounters`, `eventParticipantRegistrationCounters`, `eventCompanyRegistrationCounters` and `eventRegistrationIdempotency` subcollections. Collision-resistant hashed keys make arbitrary identifiers path-safe, while each document retains explicit edition/event identity. Participant callables write `origin: PARTICIPANT`; trusted Company Portal submission writes `origin: COMPANY` plus the owning `companyId` and `batchId`. Company-origin entries are visible to their participant UID list through the existing sanitized listing callable, but remain client-write denied.

## Company Portal foundation

`editions/{editionId}/companyAccounts/{companyId}` is the admin-reviewed edition/company access record. Status is `PENDING | APPROVED | REJECTED | REVOKED`; it records requester, approver/reviewer and trusted timestamps. Explicit representatives live below it at `roleAssignments/{uid}` with role `COMPANY_ADMIN | HR` and status `ACTIVE | REVOKED`. Access requires an approved account, active assignment and active canonical Company Master on every trusted operation. No global-user or membership field is an HR authority flag.

Single-use invitations live at `companyAccounts/{companyId}/invitations/{invitationId}`. The raw random token is returned once; only its SHA-256 digest is stored in the backend-only `companyInvitationTokens/{digest}` lookup. Invitations expire after seven days, can be revoked before use and require the accepting authenticated participant to hold a matching edition membership. Associate acceptance creates `associates/{uid}` in `PENDING_VERIFICATION`; HR verification advances it to `VERIFIED`, while revocation is retained.

`editions/{editionId}/companyBatches/{batchId}` stores edition/company identity, immutable company snapshot, creator, server-validated event/participant items, one authoritative fee per entry, INR total, registration IDs, consent counts, payment correlation, failure reason, deadlines and audit timestamps. Group pricing is one event fee per group entry regardless of participant count. Drafts have no hold deadline and create no registrations or capacity claims.

The active state flow is `DRAFT -> AWAITING_CONSENT -> READY_FOR_PAYMENT | CONFIRMED | CANCELLED | EXPIRED`. `PENDING_PAYMENT` is reserved for a later payment-order transition. Submission creates all child registrations and consent documents atomically and places participant counters on bounded holds. Consent is stored at `editions/{editionId}/eventRegistrationConsents/{sha256(registrationId,userId)}` with explicit `editionId`, `registrationId`, `batchId`, `companyId`, owner UID, `PENDING | ACCEPTED | DECLINED | CANCELLED | EXPIRED`, deadline and audit timestamps. Consent documents are backend-only; the owner acts through an authenticated callable and cannot consent for another associate.

All required participants must accept. Final consent revalidates account/role, active company, edition/event windows, user/membership/associate state, fees and all limits. It claims event and company capacity for every child together. A free batch confirms atomically. A paid batch becomes `READY_FOR_PAYMENT` for 15 minutes while registrations remain unconfirmed `PENDING_PAYMENT`. Decline cancels the whole submitted batch; scheduled expiry releases participant/event/company holds exactly once and preserves terminal history. Draft editing is limited to the creator and only before submission.

`editions/{editionId}/paymentOrders/{orderId}` is reserved as a backend-only provider-independent contract for participant registrations and company batches. Provider, merchant configuration, trusted order creation, signed webhooks, refunds, receipts and reconciliation remain unimplemented.

## Scoring invariants

- Winners sharing a configured position each receive its full points.
- A group award contributes points once to the company/group entry, not per participant.

## TBD

Provisional-user matching/claim/merge; participant-identity policy administration; allocator deployment/recovery; audited company-request reservation recovery/migration; legacy duplicate Company Master remediation and production reservation rollout audit; exceptional edition reopen; edition cloning; race-free edition-code reservation; machine-readable event eligibility; payment settlement/refund transitions; staged/chunked company batches above the atomic limit; chest-number uniqueness; judge assignment/anonymity; result corrections/audit; and retention.

Company directory derives rows from existing `editions/{editionId}/memberships` and `editions/{editionId}/eventRegistrations` by canonical companyId. No new stored collections, backfill or verification flags. Registration attribution is the immutable recorded company at entry creation; actual entries count one per registration record regardless of origin or group size, separate from batch drafts.

Expired registrations/batches remain stored as terminal EXPIRED records for operational integrity; normal lists, registration counts and CSV exclude them. Payment status is independent of registration status; cancelled registrations are unchanged.

UC-25 private records: editions/{editionId}/companyAccounts/{companyId}/employeeRoster/{hash(employeeNumber)} stores editionId/companyId/id/name/normalized employeeNumber/10-digit mobile/nullable linkedUserId and linkedTarangId/createdAt/createdByUid/updatedAt/linkedByUid. Sibling employeeMobileReservations/{hash(mobile)} and employeeUserReservations/{hash(uid)} store editionId/companyId/employeeId/createdAt. Scoped uniqueness by company and edition; no cross-company identity assumption. Existing member and associate documents remain untouched. Hash is a deterministic key, not anonymization. No migration; future accountless participation must reconcile identity before quota usage.

## HR accountless identities

Server-only `hrMobileClaims/{mobileDigest}/editions/{editionId}` holds company, roster employee ID, reserved Tarang ID, internal participant key and claimed UID (null before claim). `editions/{editionId}/hrParticipantIdentities/{participantKey}` holds scoped employee name and identity, never a synthetic global account. Provisional keys use `hr:` prefix. Company batch `registrationMode: HR_ROSTER` distinguishes HR authorization from participant consent. Claim moves active entries and participant counters atomically to verified UID; event/company counters and registration IDs stay unchanged. Terminal expired history remains retained for audit only. Existing allocator reserves IDs even before membership creation.

### Profile enrichment and email notifications
`users/{uid}` adds nullable `gender` on creation, required at profile completion (legacy documents may omit it until updated). Gender values: `MALE`, `FEMALE`, `OTHER`, `PREFER_NOT_TO_SAY`. Email is required on completion. `employeeRoster` records may add the same optional gender field. `emailNotifications/{deterministicId}` is backend-only: `kind`, `recipientUid`, `editionId` (nullable), `sourceId`, `status: AWAITING_EMAIL_VERIFICATION`, `createdAt`. No raw email or message content is copied into this queue.

Test programme preview uses existing edition isTest/status and event status fields; registration-open test edition and published event metadata is publicly readable in the testing rollout, with no changes to grants, memberships, registration records or schemas.

Stage 1 internal Cofee documents at `editions/{editionId}/paymentOrders/{id}` store deterministic checkout ID, edition ID, payer UID, sorted registration IDs, integer paise, INR, sandbox branch/provider, provider order ID (nullable), earliest expiry, created/updated/paid timestamps and state CREATED/SUBMITTING/CREATE_UNCERTAIN/PENDING/PAID/REFUND_PENDING. This is a concrete sandbox-only schema separate from the previously reserved generic payment contract; no existing records are migrated. Linked participant registrations store the server-generated ID; free/HR entries stay unlinked. No raw gateway payloads, credentials or customer contacts are persisted in payment orders.

Stage 2 reuses Stage 1 order schema unchanged; participant callable returns sanitized summaries only. SDK session details are not persisted in Firestore. Customer information is sourced from the existing verified user profile and not stored in order records.


Sandbox payment orders optionally store recoveryApprovedAt (Timestamp) and recoveryApprovedByUid (owner/admin UID), set together on the one-time recovery claim. Old documents need no migration. Existing links, amount and deadline remain unchanged.
