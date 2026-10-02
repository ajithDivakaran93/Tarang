# Data model direction

This records boundaries, not a final Firestore schema. Collection names, paths, fields, retention and denormalization are TBD.

## Global

- **User identity:** persistent Firebase Auth identity across editions; mobile is primary and email secondary.
- **Company Master:** canonical company independent of festival editions.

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

Tarang ID syntax/generation authority; edition lifecycle; event types/eligibility; registration states; company verification roles; invitations; chest-number uniqueness; judge assignment/anonymity; result corrections/audit; and retention.
