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

Edition joining, Tarang ID allocation, company selection and registrations remain unimplemented.

Future HR-created provisional people require a trusted backend claim/merge workflow. No current client workflow creates provisional global users.

## Company

An HR user is associated with Company Master and requires edition-relevant admin verification. Invitation links, in-app bulk registration, verification and consolidated payments are planned but not implemented.

## Volunteer

Within assigned edition/event scope, verify participants and allocate chest numbers. Assignment, override and uniqueness rules are TBD.

## Judge / coordinator

Judging normally occurs on paper using chest/anonymous identifiers. An authorized judge or coordinator later enters final results. Result/scoring logic is deferred.

## Admin

Manage editions/configuration, verify company access and oversee operations. Role hierarchy, approvals and audit requirements are TBD.

Certificates (on-demand PDF, no stored PDF), optional QR and WhatsApp are in scope but deferred.
