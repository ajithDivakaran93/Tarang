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

The membership document ID is the Firebase Auth UID. The stored `userId` matches that document ID, and the stored `editionId` matches the edition path. This structurally permits one successful membership per user per edition. Membership has no pending/rejected/withdrawn lifecycle. It exists only after a later trusted backend operation successfully validates joining and allocates the Tarang ID.

`editionId`, `userId` and `companyId` are constrained to 1-128 non-whitespace, non-slash characters. `tarangId` is non-empty and at most 80 characters. `companyNameSnapshot` is non-empty and at most 120 characters. The snapshot records the Company Master name at membership creation and is not rewritten automatically after a company rename or deactivation. Participants cannot change membership company in Phase 1C.

All membership client writes are denied in Phase 1C.1. No membership fields are added to `users/{uid}`.

### `editions/{editionId}/companyRequests/{requestId}`

```text
editionId: string
userId: string
requestedName: string
normalizedRequestedName: string
status: PENDING | APPROVED | REJECTED | WITHDRAWN
resolvedCompanyId: string | null
createdAt: Timestamp
updatedAt: Timestamp
resolvedAt: Timestamp | null
resolvedByUid: string | null
```

Requested names are non-empty and at most 120 characters. They are normalized using the Company Master rule: trim, lowercase and collapse repeated whitespace. Normalization supports deterministic comparison but is not a uniqueness guarantee.

`PENDING` requests have null resolution fields. `APPROVED`, `REJECTED` and `WITHDRAWN` are terminal and record `resolvedAt` plus the acting `resolvedByUid`; only `APPROVED` records a `resolvedCompanyId`. Allowed transitions are `PENDING -> APPROVED`, `PENDING -> REJECTED` and `PENDING -> WITHDRAWN`.

Historical terminal requests remain stored. A future backend transaction will enforce one active `PENDING` request per user/edition using the backend-only deterministic reservation path `editions/{editionId}/companyRequestReservations/{uid}`. The reservation points to the active request and is released when that request becomes terminal; it is not a user-visible source of history.

An Other-company request does not create membership or issue a Tarang ID while pending. Submission and resolution are not implemented in Phase 1C.1.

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

Issued Tarang IDs are immutable, unique within their edition and never reused. Gaps are acceptable. Policy changes never rewrite issued IDs. Phase 1C.1 defines and validates the policy contract but does not configure editions or allocate IDs.

### Backend-only support documents

`editions/{editionId}/internal/tarangIdAllocator` reserves the future transactional allocator state (`editionId`, `nextSequence`, `updatedAt`). `editions/{editionId}/companyRequestReservations/{uid}` reserves one pending company request (`editionId`, `userId`, `requestId`, `createdAt`). Both paths are inaccessible to all client SDK callers, including admins.

No Phase 1C.1 production query requires a composite index, so `firestore.indexes.json` remains empty. Future participant discovery, active-company search and cross-edition reporting indexes must be added only with their implementing queries.

## Scoring invariants

- Winners sharing a configured position each receive its full points.
- A group award contributes points once to the company/group entry, not per participant.

## TBD

Provisional-user matching/claim/merge; participant-identity policy administration; allocator deployment/recovery; exceptional edition reopen; edition cloning; race-free edition-code and Company Master name reservation; event types/eligibility; registration states; company verification roles; invitations; chest-number uniqueness; judge assignment/anonymity; result corrections/audit; and retention.
