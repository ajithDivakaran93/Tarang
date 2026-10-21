# Security baseline

Firestore permits only the Phase 1A owner operations on `users/{uid}`. An authenticated user may read their own document, create the exact minimal initial shape when its mobile matches the Firebase Auth phone claim, and update only profile fields. UID, verified mobile, verification state, status and creation time are immutable to clients; extra fields and cross-user reads are denied. All other Firestore paths and all Storage paths remain denied.

Phase 1B adds narrowly scoped reads and claim-gated administration:

- Anyone may read an edition only when `isPublic == true`; admins may read all editions.
- Authenticated users may read only `ACTIVE` Company Master records; admins may read active and inactive companies. Unauthenticated Company Master reads are denied.
- Edition writes require a Firebase ID token custom claim of `admin: true`. Company Master writes require the same server-issued claim inside trusted callables; direct client company writes are denied. The admin route check remains UX only.
- Edition creation is constrained to the exact schema and `DRAFT` status. Codes and creation timestamps are immutable. Status changes may only advance one approved lifecycle step and must be separate from configuration edits.
- Company creation/update/status changes are schema-validated trusted operations. Company deletion remains unavailable; status changes preserve the record and its normalized-name reservation.

The custom claim is a temporary Phase 1B authorization bridge, not the final role model. It must be issued by a trusted administrator/Admin SDK and is never written to `users/{uid}`. The future role-assignment model, claim synchronization, revocation latency, production bootstrap and audit flow remain TBD.

Authentication proves identity, not edition authorization. Authorization must consider identity, edition membership, verified role/assignment and resource scope. Route guards are not security boundaries.

Firebase Hosting SPA rewrites are delivery behavior, not access control. Direct requests to protected paths receive only the public application shell; authenticated session checks, admin custom claims and Firestore rules continue to protect data and actions. Hosting-only commands must use `--only hosting` or preview-channel commands so they cannot deploy Firestore, Storage or Functions changes.

Company access requires server-verifiable admin approval. Judge views minimize identity. Sensitive actions—role grants, verification, identifiers, bulk operations, chest allocation, final results and scoring—require trusted backend validation and suitable auditability.

`VITE_` values are public bundle inputs, never secrets. Service and future provider credentials use managed backend secrets. Environments use separate projects.

Firebase Auth is the authority for phone ownership. Manually typed numbers are normalized for the request but are never marked verified until Firebase returns an authenticated user. Web phone authentication retains Firebase reCAPTCHA and abuse controls. Suspended/deactivated accounts are blocked by session routing; because client routing is not a security boundary, future protected data must also check status/authorization in rules or trusted backend code.

Security rules are tested through Firestore Emulator for global-user protections, public/private edition visibility, claim-gated admin writes, forward-only lifecycle changes, active/inactive company visibility and the fallback deny policy.

## Phase 1C.1 edition data foundation

- A valid membership at `editions/{editionId}/memberships/{uid}` may be read by its authenticated owner only when the stored `editionId` and `userId` match the path and the owner's global user is verified, `ACTIVE` and profile-complete. The existing `admin: true` claim may read valid memberships.
- Company requests may be read only by their active, profile-complete owner or an existing `admin: true` caller, and only when their stored `editionId` matches the path.
- All membership and company-request creates, updates and deletes are denied to client SDKs, including admin clients. Later trusted backend operations are responsible for eligibility, schema and cross-record invariants.
- Participant identity settings are not participant-readable. Valid settings are admin-readable for a future configuration screen, but all client writes are denied.
- Tarang ID allocator state and pending-company-request reservations are backend-only. The admin custom claim does not grant client access.
- Default deny remains in force for every other path. Phase 1C.1 itself introduced no Cloud Functions or operational write path; Phase 1C.2A adds only the trusted existing-company join described below.

Admin SDK code bypasses Firestore rules. Phase 1C.2A's `joinEdition` callable therefore authenticates from callable context and repeats global-user, active/profile-complete, public-registration-open edition, active-company, participant-identity policy, path/data scope, duplicate-membership and allocator checks inside one transaction. The caller cannot provide a UID, Tarang ID, sequence, company snapshot or timestamps.

Same-company retries still require the current caller's global user to be valid, `ACTIVE` and profile-complete. They return an internally valid existing membership without allocating again, even if registration has since closed or the historical company/policy is no longer join-eligible. A different-company retry is rejected because participant company changes are not permitted. Malformed existing membership or allocator data fails closed. Expected failures use stable callable error codes; unexpected Admin/Firestore failures are translated to a generic `internal` response without exposing diagnostic details. The callable returns only membership identity fields and never allocator state or sensitive user data.

The Admin SDK remains the only membership/allocator write authority. Phase 1C.1 rules are unchanged: direct membership writes and every allocator client read/write remain denied, including for `admin: true` clients.

Phase 1C.2B.1 adds two authenticated trusted operations. `submitCompanyRequest` derives UID from callable authentication, revalidates the current global user and public registration-open edition, rejects existing membership, normalizes the requested name on the server, and rejects a currently visible active exact-normalized Company Master match. `withdrawCompanyRequest` revalidates the current global user and requires exact edition scope, ownership, pending state and reservation consistency. Neither operation writes users, companies, memberships or allocator state.

Request and reservation changes are transactional. The deterministic reservation prevents concurrent pending requests, while an edition-scoped, pending-only query capped at two results detects an orphaned or duplicate pending request without scanning terminal history. For first-time membership creation, `joinEdition` and `resolveCompanyRequest` participate in the same reservation/pending-state check. The deterministic reservation—not a query phantom assumption—is the serialization point for supported request writers. Malformed or inconsistent state fails closed; there is no automatic cleanup or recovery path.

Phase 1C.2B.2 authorizes `resolveCompanyRequest` only when callable authentication carries `admin: true`; admin state is never accepted from input. Approval revalidates the request owner, registration-open public edition, membership absence, company/policy/allocator state and the matching pending reservation. It atomically resolves or creates the company, allocates membership, records the decision/admin/timestamp/company audit fields and releases the reservation. Rejection intentionally does not require an open edition or active participant and changes only the request plus reservation. Terminal retries verify stored decision and membership/company relationships without rewriting audit history.

Company Master create, rename and status writers are migrated to admin-claim callables. A deterministic SHA-256 normalized-name reservation serializes all supported writers, including approval. Direct client writes to both companies and reservations are denied, even to admin clients. Exact-name queries protect legacy unreserved records: one canonical owner may be backfilled; zero is available; duplicates or mismatched reservations fail closed. No automated duplicate merge is provided.

Production migration must fail closed. First audit and resolve any legacy normalized-name duplicates, then deploy and verify the `us-central1` Functions while the old client remains live. Start a short Company Master administration maintenance window, deploy the tightened Firestore rules, and immediately deploy the callable-enabled client. Cached legacy clients will then receive denied direct writes and must refresh; they cannot bypass the reservation protocol. Verify callable mutations and rule denials before ending the maintenance window. Deploying the callable client before the rules without this write freeze is unsafe because older cached clients could continue direct writes.

Phase 1C.3A adds no write permission. Public discovery uses an `isPublic == true` Firestore query and defensively filters mapped results; a private direct read is presented exactly like a missing edition. Registration entry reads only `editions/{editionId}/memberships/{request.auth.uid}` after the existing active/profile-complete session is established. The return-to parameter is restricted to a local `/editions/:editionId/register` path with no query or fragment, preventing external or unrelated-route redirects.

Phase 1C.3B does not broaden Firestore rules. Authenticated participants discover companies only with the rule-compatible `status == ACTIVE` query. The participant request query is constrained to the route edition, authenticated UID and `PENDING` status, capped at two results, and every mapped document is revalidated for exact edition/user ownership. Membership reads remain one exact owner document. Joining, submission and withdrawal use callable authentication and the trusted transaction handlers described above; the browser never writes Company Master, memberships, company requests, reservations, identity policy or allocator state. A Tarang ID is displayed only after the exact membership is re-read from Firestore.

Callable errors are stable enough for later UI mapping: `unauthenticated` covers missing/invalid callable identity; `invalid-argument` covers malformed or extra input; `not-found` covers a missing required user, edition or request; `permission-denied` covers inactive accounts and cross-user withdrawal; `already-exists` covers an active normalized Company Master match or a conflicting pending name; `failed-precondition` covers eligibility, lifecycle and inconsistent stored state; and unexpected backend failures become a generic `internal` response without diagnostic leakage.

TBD: final roleAssignments schema and claim synchronization, production admin bootstrap, broader admin mutation audit schema, App Check, PII retention/deletion, consent, rate limits, OTP abuse controls, field visibility, legacy Company Master duplicate remediation and recovery procedures.
