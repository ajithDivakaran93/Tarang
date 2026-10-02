# Security baseline

Firestore and Storage currently deny all client access. Open access collection-by-collection only with implemented workflows and emulator-backed rule tests.

Authentication proves identity, not edition authorization. Authorization must consider identity, edition membership, verified role/assignment and resource scope. Route guards are not security boundaries.

Company access requires server-verifiable admin approval. Judge views minimize identity. Sensitive actions—role grants, verification, identifiers, bulk operations, chest allocation, final results and scoring—require trusted backend validation and suitable auditability.

`VITE_` values are public bundle inputs, never secrets. Service and future provider credentials use managed backend secrets. Environments use separate projects.

TBD: role/claim strategy, admin bootstrap, App Check, audit schema, PII retention/deletion, consent, rate limits, OTP abuse controls, field visibility and recovery procedures.
