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
- **Edition membership:** links a global user to an edition and holds its configurable-format Tarang ID.
- **Company participation:** links Company Master to an edition and holds verification/participation state.
- **Event configuration:** edition-owned prize positions and points.
- **Registration/entry:** edition/event participation; group entries contain participant references without mandatory team names.
- **Operational verification:** event-wise verification and chest-number allocation.
- **Result:** authorized final entry from paper judging, anonymized where applicable.

Every edition-scoped document contains `editionId`, even if nested below an edition path.

## Scoring invariants

- Winners sharing a configured position each receive its full points.
- A group award contributes points once to the company/group entry, not per participant.

## TBD

Provisional-user matching/claim/merge; Tarang ID syntax/generation authority; exceptional edition reopen; edition cloning; race-free edition-code and Company Master name reservation; event types/eligibility; registration states; company verification roles; invitations; chest-number uniqueness; judge assignment/anonymity; result corrections/audit; and retention.
