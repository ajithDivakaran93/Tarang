# Season 4 edition configuration

Phase 1C.4B prepares the reviewed configuration for a future administrator-created edition. It does not create or modify Firebase data. Season 4 uses the existing `editions/{editionId}` schema and the existing admin edition workflow; it is not a special domain type.

## Reviewed initial values

| Admin field | Initial value |
| --- | --- |
| Edition name | `Tarang Season 4` |
| Edition code | `tarang-2027` |
| Season label | `Season 4 \| 2027` |
| Status | `DRAFT` (assigned automatically on creation) |
| Festival start/end | Unset until exact dates are approved |
| Registration open/close | Unset until exact dates are approved |
| Publicly visible | Off |
| Featured edition | Off |
| Branding title | `Tarang Season 4` |
| Branding subtitle | `Infopark, Kochi · January–February 2027` |
| Edition logo URL | Unset until an approved Season 4 logo asset is available |
| Feature flags | Off unless the corresponding workflow is separately approved |

The broad January–February 2027 period is presentation copy, not a substitute for approved Firestore timestamps. Until exact dates are entered, public surfaces use the existing `Dates to be announced` and `Registration dates to be announced` fallbacks.

## Authorized admin workflow

1. An authenticated administrator with the server-issued `admin: true` claim opens `/admin/editions/new`.
2. The administrator enters the reviewed initial values above. The existing service validates and normalizes the stable code, checks code uniqueness and creates the edition in `DRAFT`.
3. Firestore generates the edition document ID. `tarang-2027` remains the stable `code` field; it must never be assumed to be the document ID. Public, admin and registration routes use the generated document ID.
4. The edition remains private and non-featured until each control receives explicit approval. A private edition is not returned by public discovery even if its featured flag is accidentally enabled.
5. Exact festival and registration timestamps are added only after organizer approval. Dates never change lifecycle status automatically.
6. Lifecycle transitions are explicit and forward-only:

   ```text
   DRAFT -> CONFIGURATION -> REGISTRATION_OPEN -> REGISTRATION_CLOSED -> LIVE
         -> RESULT_FINALIZATION -> COMPLETED -> ARCHIVED
   ```

7. Moving to `REGISTRATION_OPEN` requires separate approval and operational readiness. Public registration actions are derived only from this lifecycle state, never from the configured dates.
8. When both `isPublic` and `isFeatured` are enabled, the edition can occupy the homepage featured presentation. When only `isPublic` is enabled, it appears in `/editions` and is available at `/editions/{editionId}`. Registration entry at `/editions/{editionId}/register` remains unavailable unless status is `REGISTRATION_OPEN`.

## Scope boundary

This configuration does not create the Season 4 edition, alter security rules or indexes, publish an edition, approve a Season 4 logo, configure participant identity allocation, or open registration. Those remain explicit administrative or separately reviewed actions.

## Participant ID configuration in edition settings

The admin edition edit page provides an independent Tarang ID configuration form. Existing valid participant identity policies (including manually provisioned ones) are loaded without migration. Choose a prefix, sequence padding (1–12 digits), and starting sequence that fits the padding. The preview represents the first configured ID, not a live allocator counter. No Season 4 prefix is automatically saved.

The admin-only get/save callables use the existing policy schema and transactional reads of the edition, policy, allocator, and first membership. Writes are permitted only in DRAFT or CONFIGURATION with no allocator or memberships; registration opening permanently locks normal admin edits. Existing client-write denials remain unchanged. Do not manually reset the allocator or change a policy after allocation. Deploy the reviewed Functions and Hosting build before using the panel. Configure the identity policy before moving to REGISTRATION_OPEN.
