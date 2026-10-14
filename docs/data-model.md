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
resolvedCompanyId: string | null
createdAt: Timestamp
updatedAt: Timestamp
resolvedAt: Timestamp | null
resolvedByUid: string | null
```

Requested names are non-empty and at most 120 characters. They are normalized using the Company Master rule: trim, lowercase and collapse repeated whitespace. Normalization supports deterministic comparison but is not a uniqueness guarantee.

`PENDING` requests have null resolution fields. `APPROVED`, `REJECTED` and `WITHDRAWN` are terminal and record `resolvedAt` plus the acting `resolvedByUid`; only `APPROVED` records a `resolvedCompanyId`. Allowed transitions are `PENDING -> APPROVED`, `PENDING -> REJECTED` and `PENDING -> WITHDRAWN`.

Historical terminal requests remain stored. Phase 1C.2B.1 enforces one active `PENDING` request per user/edition using the backend-only deterministic reservation path `editions/{editionId}/companyRequestReservations/{uid}`. The reservation points to the active request and is released atomically when its owner withdraws that request; it is not a user-visible source of history.

An Other-company request does not create membership or issue a Tarang ID while pending. Phase 1C.2B.1 implements trusted submission and `PENDING -> WITHDRAWN` only. Approval, rejection, Company Master creation/mapping, membership creation and Tarang ID allocation from a request remain later trusted admin work.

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

Allocator update and membership creation occur in one Firestore transaction. A committed transaction permanently consumes its sequence even if trusted operations later remove a membership; normal membership deletion is not implemented. An aborted transaction does not issue or consume a number. Firestore transaction retries serialize concurrent allocator updates, producing unique edition-scoped IDs. When `nextSequence` no longer fits `sequencePadding`, joining fails closed rather than expanding the configured format.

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

No Phase 1C.1 production query requires a composite index, so `firestore.indexes.json` remains empty. Future participant discovery, active-company search and cross-edition reporting indexes must be added only with their implementing queries.

## Scoring invariants

- Winners sharing a configured position each receive its full points.
- A group award contributes points once to the company/group entry, not per participant.

## TBD

Provisional-user matching/claim/merge; participant-identity policy administration; allocator deployment/recovery; audited company-request reservation recovery/migration; exceptional edition reopen; edition cloning; race-free edition-code and Company Master name reservation; event types/eligibility; registration states; company verification roles; invitations; chest-number uniqueness; judge assignment/anonymity; result corrections/audit; and retention.
