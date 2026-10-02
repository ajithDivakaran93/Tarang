# Data model direction

This records boundaries, not a final Firestore schema. Collection names, paths, fields, retention and denormalization are TBD.

## Global

- **User identity:** persistent Firebase Auth identity across editions; mobile is primary and email secondary. Phase 1A stores claimed accounts at `users/{uid}`, where the document ID is the Firebase Auth UID.
- **Company Master:** canonical company independent of festival editions.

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

- **Edition:** configuration and lifecycle for one occurrence.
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

Provisional-user matching/claim/merge; Tarang ID syntax/generation authority; edition lifecycle; event types/eligibility; registration states; company verification roles; invitations; chest-number uniqueness; judge assignment/anonymity; result corrections/audit; and retention.
