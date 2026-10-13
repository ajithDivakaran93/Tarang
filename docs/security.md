# Security baseline

Firestore permits only the Phase 1A owner operations on `users/{uid}`. An authenticated user may read their own document, create the exact minimal initial shape when its mobile matches the Firebase Auth phone claim, and update only profile fields. UID, verified mobile, verification state, status and creation time are immutable to clients; extra fields and cross-user reads are denied. All other Firestore paths and all Storage paths remain denied.

Phase 1B adds narrowly scoped reads and claim-gated administration:

- Anyone may read an edition only when `isPublic == true`; admins may read all editions.
- Authenticated users may read only `ACTIVE` Company Master records; admins may read active and inactive companies. Unauthenticated Company Master reads are denied.
- Edition and company writes require a Firebase ID token custom claim of `admin: true`. The same authorization is checked in the admin route for UX, but Firestore rules remain the security boundary.
- Edition creation is constrained to the exact schema and `DRAFT` status. Codes and creation timestamps are immutable. Status changes may only advance one approved lifecycle step and must be separate from configuration edits.
- Company creation/update is constrained to the exact schema. Company deletion is denied; status changes preserve the record.

The custom claim is a temporary Phase 1B authorization bridge, not the final role model. It must be issued by a trusted administrator/Admin SDK and is never written to `users/{uid}`. The future role-assignment model, claim synchronization, revocation latency, production bootstrap and audit flow remain TBD.

Authentication proves identity, not edition authorization. Authorization must consider identity, edition membership, verified role/assignment and resource scope. Route guards are not security boundaries.

Firebase Hosting SPA rewrites are delivery behavior, not access control. Direct requests to protected paths receive only the public application shell; authenticated session checks, admin custom claims and Firestore rules continue to protect data and actions. Hosting-only commands must use `--only hosting` or preview-channel commands so they cannot deploy Firestore, Storage or Functions changes.

Company access requires server-verifiable admin approval. Judge views minimize identity. Sensitive actions—role grants, verification, identifiers, bulk operations, chest allocation, final results and scoring—require trusted backend validation and suitable auditability.

`VITE_` values are public bundle inputs, never secrets. Service and future provider credentials use managed backend secrets. Environments use separate projects.

Firebase Auth is the authority for phone ownership. Manually typed numbers are normalized for the request but are never marked verified until Firebase returns an authenticated user. Web phone authentication retains Firebase reCAPTCHA and abuse controls. Suspended/deactivated accounts are blocked by session routing; because client routing is not a security boundary, future protected data must also check status/authorization in rules or trusted backend code.

Security rules are tested through Firestore Emulator for global-user protections, public/private edition visibility, claim-gated admin writes, forward-only lifecycle changes, active/inactive company visibility and the fallback deny policy.

TBD: final roleAssignments schema and claim synchronization, production admin bootstrap, admin mutation audit schema, App Check, PII retention/deletion, consent, rate limits, OTP abuse controls, field visibility and recovery procedures.
