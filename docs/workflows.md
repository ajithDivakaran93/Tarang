# Workflow boundaries

## Participant

Phase 1A implements only global identity:

1. Enter an Indian mobile number, normalized to E.164 with `+91`.
2. Pass Firebase web reCAPTCHA and request an OTP.
3. Verify the OTP; Firebase Auth becomes the authority for phone ownership and restores future sessions.
4. Resolve `users/{uid}` or create the minimal global record from verified Firebase phone data.
5. Complete required full name and optional email when `profileCompleted` is false.
6. Enter the authenticated participant workspace placeholder, or see a neutral unavailable screen when status is suspended/deactivated.
7. Sign out through Firebase Auth.

Phase 1C.1 defines edition membership, company-request and participant-identity contracts plus their read-only/client-denied security boundary. Edition joining, Tarang ID allocation, company selection UI and registrations remain unimplemented.

Future HR-created provisional people require a trusted backend claim/merge workflow. No current client workflow creates provisional global users.

## Company

An HR user is associated with Company Master and requires edition-relevant admin verification. Invitation links, in-app bulk registration, verification and consolidated payments are planned but not implemented.

Phase 1B implements only admin-managed Company Master. Admins list/search, create, edit and activate/deactivate global company records. Deactivation replaces deletion. Normalized names prevent obvious duplicates in the application service.

Approved later Phase 1C behavior: when a participant cannot find an active company, they may select “Other” and submit an edition-scoped request. The request starts `PENDING` and may move once to `APPROVED`, `REJECTED` or `WITHDRAWN`; terminal requests remain as history. Only one `PENDING` request per participant/edition is allowed and will be protected by a trusted backend reservation transaction.

While the request is pending, no membership is created and no Tarang ID is issued. A later admin backend workflow may map an approved request to an existing Company Master record or create a new master record safely, then create membership and allocate its ID. Participants never write Company Master, company requests or memberships directly in Phase 1C.1.

For a future existing-company join, eligibility requires an authenticated, active, profile-complete global user; a public edition in `REGISTRATION_OPEN`; no existing membership; and an active selected company. The future backend operation must evaluate these conditions atomically where applicable. It is not implemented in Phase 1C.1.

Tarang ID follows the edition-configured `{prefix}-{zeroPaddedSequence}` concept. Prefix is never inferred from year/name/code. Allocation will be transactional and backend-only; IDs are immutable and never reused, and gaps are acceptable. Phase 1C.1 supplies contracts and validation only.

## Volunteer

Within assigned edition/event scope, verify participants and allocate chest numbers. Assignment, override and uniqueness rules are TBD.

## Judge / coordinator

Judging normally occurs on paper using chest/anonymous identifiers. An authorized judge or coordinator later enters final results. Result/scoring logic is deferred.

## Admin

Phase 1B admins manage editions and Company Master. An edition is created in `DRAFT` and moves only through explicit actions:

```text
DRAFT -> CONFIGURATION -> REGISTRATION_OPEN -> REGISTRATION_CLOSED -> LIVE
      -> RESULT_FINALIZATION -> COMPLETED -> ARCHIVED
```

Configured dates never trigger status automatically. Ordinary UI provides no backward transition or archive reopen. Exceptional reopen authority, validation and audit are TBD.

Admin routing and Firestore writes require a trusted `admin: true` Firebase custom claim as a temporary bridge. Final role assignment infrastructure is not implemented; claims must never be self-assigned or stored as mutable user-profile fields.

Certificates (on-demand PDF, no stored PDF), optional QR and WhatsApp are in scope but deferred.
