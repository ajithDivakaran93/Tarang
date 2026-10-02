# Security baseline

Firestore permits only the Phase 1A owner operations on `users/{uid}`. An authenticated user may read their own document, create the exact minimal initial shape when its mobile matches the Firebase Auth phone claim, and update only profile fields. UID, verified mobile, verification state, status and creation time are immutable to clients; extra fields and cross-user reads are denied. All other Firestore paths and all Storage paths remain denied.

Authentication proves identity, not edition authorization. Authorization must consider identity, edition membership, verified role/assignment and resource scope. Route guards are not security boundaries.

Company access requires server-verifiable admin approval. Judge views minimize identity. Sensitive actions—role grants, verification, identifiers, bulk operations, chest allocation, final results and scoring—require trusted backend validation and suitable auditability.

`VITE_` values are public bundle inputs, never secrets. Service and future provider credentials use managed backend secrets. Environments use separate projects.

Firebase Auth is the authority for phone ownership. Manually typed numbers are normalized for the request but are never marked verified until Firebase returns an authenticated user. Web phone authentication retains Firebase reCAPTCHA and abuse controls. Suspended/deactivated accounts are blocked by session routing; because client routing is not a security boundary, future protected data must also check status/authorization in rules or trusted backend code.

Security rules are tested through Firestore Emulator for own reads, cross-user denial, constrained creation, immutable fields, forbidden extra fields, allowed profile updates, and the fallback deny policy.

TBD: role/claim strategy, admin bootstrap, App Check, audit schema, PII retention/deletion, consent, rate limits, OTP abuse controls, field visibility and recovery procedures.
