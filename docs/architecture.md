# Architecture

Tarang is a React SPA backed by Firebase. The frontend is organized by product feature. Each feature may own pages, components, models, services and repositories. Shared UI/types live in `src/shared`; infrastructure adapters live in `src/lib`.

Public, authentication, participant, company portal, volunteer and judge/coordinator routes retain their existing boundaries. Phase 1B adds an admin workspace for editions and Company Master. Its route check improves UX, while Firebase custom claims and Firestore rules provide the actual authorization boundary.

## Dependency direction

```text
page/component -> feature service/use case -> repository -> Firebase SDK
                                           -> trusted backend function
```

Firebase SDK calls do not belong in UI components. Sensitive mutations and cross-record invariants belong in trusted backend functions, protected by data-layer rules.

Phase 1B's Company Master screens retain their service/repository boundary, but Phase 1C.2B.2 migrates create, rename and status mutations from direct client Firestore writes to admin-claim callables. Reads remain direct and rule-filtered. This preserves the existing admin experience while moving normalized-name uniqueness into one trusted transaction protocol.

Phase 1C.1 adds contracts and security boundaries. Phase 1C.2A adds the first trusted backend vertical slice: the `joinEdition` callable validates an authenticated participant and atomically allocates a Tarang ID plus membership for an existing active Company Master record. Phase 1C.2B.1 adds trusted Other Company submission and participant withdrawal. Phase 1C.2B.2 adds admin-claim request approval/rejection and transactional Company Master uniqueness; participant/admin request UI remains absent.

Phase 1C.3A adds read-only participant discovery at `/editions`, public edition details at `/editions/:editionId`, and the authentication-aware entry boundary at `/editions/:editionId/register`. Public listing uses an `isPublic == true` query required by Firestore rules, then applies a defensive public-only filter in the service. Private or missing detail records share one non-sensitive unavailable state. Registration availability follows lifecycle status only; configured dates are presentation data, not an authorization decision.

The registration entry reads only `editions/{editionId}/memberships/{uid}` after the existing session reaches `AUTHENTICATED`. The route preserves a narrowly allowlisted local registration return path through OTP and profile completion; external URLs, query strings, fragments and unrelated application paths are discarded.

Phase 1C.3B completes the participant client boundary without granting client writes. The participant registration repository queries Company Master with `status == ACTIVE`, reads only the caller's edition-scoped `PENDING` company request, and invokes the existing `us-central1` callables for joining, request submission and withdrawal. UI components contain no Firebase logic. After a successful join callable, the page re-reads the exact owner membership before displaying a Tarang ID; callable response data is validated but is never treated as the visual source of registration success. Request actions similarly re-read authoritative request/membership state, and edition/user scope changes invalidate stale async responses.

Phase 1C.4A changes presentation only. Public marketing routes use a brochure-informed, photography-led shell and shared semantic tokens, while functional routes retain warm readable surfaces and the same repository/service boundaries. Bundled festival photographs are optimized extracts from the organizer-supplied Season 04 brochure and are not domain data. Edition title, season label, logo URL, dates, public visibility, featured selection and registration state continue to come from the edition document. A campaign treatment may be selected only from explicit edition configuration; the UI does not infer Season 4 from year, code or route.

Phase 1C.4B verifies Season 4 preview readiness through that same generic pipeline. The reviewed `tarang-2027` value is the stable edition code, not a Firestore path. Creation continues to use a generated document ID, and public/detail/registration routes use that generated ID. No Season 4 condition is added to shared services or components; visibility, featured presentation, date fallbacks and registration availability remain data- and lifecycle-driven.

## Cloud Functions boundary

The `functions/` directory is an independently compiled Node 22 TypeScript package using Firebase Functions v2 and the Admin SDK. Its exported callables are deliberately thin; testable handlers accept an Admin Firestore instance. Emulator integration tests invoke those same handlers, so production transaction behavior is tested without real Firebase access or user accounts. Every callable and the web client explicitly use `us-central1`; changing region is a coordinated deployment migration, not an implicit SDK-default change.

The backend reuses the Phase 1C.1 pure membership contracts and validators from `src/features/membership`. The Functions compiler emits those imported pure modules into its private build output; it does not import browser Firebase initialization or UI code. Shared backend validation keeps global-user, edition, membership and Company Master semantics aligned across the callables without introducing a broader monorepo/package abstraction. `participantIdentity.ts` is the single trusted implementation of policy parsing, allocator initialization, sequence formatting/exhaustion and allocator-plus-membership writes for both direct join and approved requests.

Module B participant event registration is isolated in `src/features/registrations`. Pages call a typed service/repository boundary; callables own trusted reads and every mutation. Backend-only hashed counter and idempotency documents enforce edition-scoped limits without collection scans. The contract reserves `origin: COMPANY` and company/batch payment responsibility for Module C, but no Company user receives participant authority in Module B.

Module C lives in `src/features/companyPortal`. Company authority is resolved by trusted callables from an approved edition/company account plus an explicit active role assignment; it is never inferred from participant company selection. Backend-only invitation-token, batch and consent documents sit behind the same boundary. Draft creation/editing, submission, participant consent, capacity claims, expiry and checkout preparation are separate trusted operations. Submission creates every child registration and consent request atomically; final consent revalidates the complete batch and either moves every entry together to free confirmation or a consolidated company-paid hold. Module B and Module C share the same participant, company and event counters. Separate schedulers own participant-origin and company-origin expiry so a hold cannot be released twice. `src/features/payments` currently contains provider-independent contracts only; no gateway adapter, payment order or settlement writer exists.

Company batch submission is deliberately bounded to 10 entries and 100 participant slots so all-or-nothing creation and finalization fit safely within one Firestore transaction. Larger batches fail explicitly; a staged/chunked protocol with an explicit finalization barrier and compensation model remains a later scalability milestone rather than silently weakening atomicity.

`submitCompanyRequest` and `joinEdition` coordinate through the same deterministic edition/user reservation document and both run a bounded query for at most two `PENDING` requests before writing. This ensures a participant cannot atomically acquire membership while retaining a pending Other Company request. The reservation is the concurrency serialization point; the query is a fail-closed integrity check for orphaned or duplicate pending state, while terminal request documents remain the audit/history source. A missing, malformed or inconsistent reservation is never repaired implicitly and fails closed. All trusted writers that can create pending state must participate in this reservation protocol; a future audited recovery tool is required for legacy or out-of-band corruption.

Global Company Master uniqueness uses `companyNameReservations/{sha256(normalizedName)}`. Every supported create/rename/status writer and request approval participates through trusted Functions transactions; direct client company writes are denied. The reservation stores the full normalized name to detect the theoretical hash-collision/malformed-state case. Inactive companies retain their name. Rename acquires the new reservation and releases the old one atomically. A legacy company without a reservation can be claimed only when an exact normalized-name query proves one canonical owner; legacy duplicates fail closed.

## Edition isolation

An edition is a durable first-class entity. Operational records carry `editionId` explicitly. Never infer scope from a mutable singleton. Global identity and Company Master remain outside edition membership/participation.

Edition-owned operational records use edition subcollections while retaining an explicit `editionId` field. For example, membership lives at `editions/{editionId}/memberships/{uid}`. This makes one membership per user/edition structural, keeps ordinary queries edition-scoped and allows authorized collection-group reporting later without creating a second source of truth. Every backend write must verify that the stored `editionId` matches its path. Cross-edition client reads are not implied by collection-group support.

Feature-owned production membership contracts live in `src/features/membership`. Shared domain types retain only genuinely shared identifiers and boundaries.

## Environments

Development, staging and production use separate Firebase projects and environment files. Local SDKs may connect to Emulator Suite. Cloud Functions source contains no project ID or production credentials; Firebase CLI project selection and the runtime environment determine the project.

The React SPA is delivered through standard Firebase Hosting. Hosting serves the Vite `dist` output and rewrites unknown URL paths to `/index.html`; React Router still owns navigation and route guards. Preview and live workflows rebuild from explicit Vite modes and may deploy Hosting only. Hosting configuration must never imply approval of a Firebase project as the production environment.

## Current administrative extensions

The edition settings panel uses admin-only get/save participant identity callables with transactional lifecycle, allocator and membership checks; existing policies retain their schema. The Company Master bulk CSV import uses admin-only preview/import callables and existing normalized-name reservations; no additional fields are introduced. The initial bulk UI currently invokes the callable SDK directly (a service-boundary refactor remains a follow-up). Admin company-request resolution is now exposed in the admin edition routes. See [use cases](use-cases.md) and [bulk import](company-bulk-import.md).

Bulk event administration adds a feature service for preview/import/publication callables, reusing the existing event schema and transactional code reservation protocol. No new collections or client mutation permissions are needed. CSV conversion is client-side for UX; trusted handlers revalidate every submitted event and lifecycle state.

Bulk event upsert extends existing preview/import callable contracts with mode and expected versions. Draft updates and edition-scoped eventImportAudit writes are atomic. CSV export uses existing admin-readable event data; no operational records are exported.

Group event maxParticipants is now nullable; existing documents with numeric limits are compatible. The event schema retains the same keys. Participant and HR validation use null as no competition-specific maximum; technical request bounds remain unchanged.

Gender eligibility adds optional event.genderEligibility and backend-only editions/{editionId}/participantEligibility/{uid} plus participantEligibilityAudit. Global profile schema remains unchanged. Admin category changes are transactional; registration reads the edition-specific category inside trusted mutation transactions. Legacy event documents remain supported.

Shared company quotas use editions/{editionId}/eventCompanyQuotas/{quotaId} and eventQuotaMemberships/{eventId}; configuration and reverse mapping update atomically. Existing eventCompanyRegistrationCounters supply held totals; no separate quota counters or expiry migration.

Publication and execution readiness are separate validation functions; no new status or collection is introduced. Published event parsing uses registration validation, and trusted updates allowlist operational fields before LIVE. Existing edition and event windows jointly bound registration. Execution readiness is advisory pending lifecycle integration.

Test editions retain normal edition-scoped collections and share global users and companies. Optional isTest is immutable after creation; absent means normal edition. Private per-edition testAccess documents support grant/revoke. Public discovery remains isPublic query; authorized direct reads use existing edition routes. Future cross-edition reports must explicitly exclude test editions by default.

Solo registration quota uses per-edition per-user lock documents, not persistent counts. Transactional query of existing registrations is authoritative; no backfill. Query uses existing participantIds array-contains index; historical entries are scanned, so monitor read cost as history grows. Lock and registration writes commit atomically.

Coordinator-led group entry keeps strict legacy registration schema and stores an atomic backend-only roster document keyed by registration ID with coordinator UID, member details and revision. Participant arrays contain coordinator only; existing expiry/cancellation release corresponding coordinator/event/company holds. Additional member identity reconciliation, per-member limits, reporting, judging and certificate integration are not yet implemented.

Participant dashboard uses existing services and client-only derived summaries; no new collection or callable. Explicit edition query selection scopes all reads; private test editions require a known direct link and existing authorization. Coordinator roster reads are sequential, with unknown state on failure; no member PII rendered in overview.

Dashboard private test discovery uses an authenticated callable returning only authorized edition IDs. It scans test editions and reads the caller's existing grants in bounded concurrent batches, then client fetches each permitted edition using existing rules. No new collection or index; read cost scales with test edition count.

Admin directory uses listAdminRegistrations with deterministic document ID cursor (100 records/page), batched global account-name reads, and getAdminRegistrationRoster for on-demand private details. Client loads all pages for accurate snapshot totals/filter/export; not a transaction-consistent snapshot and read cost scales with edition size. No new collections/indexes. Registered account names are current profiles, company/event names are snapshots.

HR workspace Phase 1 reuses getCompanyPortal and existing batch endpoints, scopes returned arrays to selected company and remounts by authenticated UID/edition. Current snapshot service limits (100 associates, 100 batches, 50 invitations per company) remain; displayed summaries are loaded-batch totals, not complete company-wide analytics. Manual employee identity and cross-flow deduplication require trusted backend design before accountless registration.

Company workspace role discovery uses the collection-group composite index `roleAssignments(editionId ASC, userId ASC)`. The frontend resolves the trusted company snapshot first and loads published events separately, allowing the approved workspace to remain usable when the event catalog fails. A missing explicit role never enables workspace actions.

`listCompanyDirectory` uses an explicit edition/company/kind/cursor contract, reuses trusted company authority within a read-only transaction per page, queries canonical membership or event registration by companyId and document ID (100 rows/page), and projects minimal metadata. UI loads pages for the selected authorized company and cancels stale requests. Employee names come from global profiles; event names and participant Tarang IDs come from registration snapshots. Reports are read-time snapshots, not cross-page transaction-consistent. Existing invitation, consent and batch services are unchanged.

Registration read views omit EXPIRED records. Admin/company directory cursors advance through raw ordered pages even when all visible rows on a page are filtered. Participant and company-batch snapshot readers scan raw document-ID pages to fill the existing visible-row limit. This preserves existing collection indexes and stored data; read cost can grow with expired history. UI filters defensively for older callable responses.

Employee roster (UC-25) uses backend-owned collections nested under edition/company account and three callables: listCompanyEmployees (100-row document ID pagination), importCompanyEmployees (atomic 1–100 rows), linkCompanyEmployee (explicit match). SHA-256 keys for normalized employee number/mobile/user reservation; Firestore create preconditions and transaction retries serialize uniqueness. UI CSV parser and backend both validate; no new dependencies. Roster is distinct from membership and verified associates; company/session component key isolates data. Linking requires current same-company membership and verified mobile, not a synthetic account or automatic consent.

## Application action feedback

The app shell mounts an identity-scoped ToastProvider, with a typed useToast notification API and ToastFeedback adapter for existing action-result state. It portals transient notifications outside page layout, retains them across route navigation and clears on account change. No operational data, persistence or backend API changes; Alert remains the persistent feedback primitive and FormField remains responsible for field validation.

### Profile and transactional email outbox
Mobile OTP remains the identity mechanism. Profile completion requires name, email and a declared gender. Firestore write triggers enqueue private notification intents independently of application transactions; no sender is enabled yet. The future provider worker must verify address ownership before sending any private messages and resolve the current trusted source records at send time.

### Participant visual composition
Presentation-only shared ParticipantHero and ParticipantEditionNav are composed in existing feature pages; the pure ParticipantDashboardContent receives buildParticipantDashboard results and approved image assets. No new domain data, Firestore access, routes, permissions, or payment APIs. The cart workspace owns its toast hook alongside the actions that invoke it.

### Admin registration route

The canonical client route is `/admin/editions/:editionId/registrations?event=...` (event optional). The former `/admin/registrations` route is a protected compatibility redirect only. The selected edition is read from the route and validated through the existing edition service; no global directory or backend authorization changes.

### Admin stabilization
Tester access accepts the original UID or an exact verified mobile lookup through the existing trusted callable; the grant still uses the UID. Admin company account list optionally returns requesterName. No new collections or indexes; mobile lookup uses the single-field mobileE164 index. Registration presentation excludes expired payment as well as expired registration status; stored state machine unchanged.

For internal acceptance, Home alone opts into a separate edition query constrained by isTest == true and status == REGISTRATION_OPEN. The ordinary public discovery and authorized tester dashboard services remain unchanged. Published event reads reuse the edition-scoped repository; no new collection or mutation path.

The public /events route owns edition discovery and URL selection, embedding the existing event explorer with browseOnly enabled; public details use the same detail component in browseOnly mode. Normal edition-specific participant routes retain membership/registration service calls. Home only discovers official featured/archive editions and does not read event records.

Cofee Stage 1 adds internal Functions modules `cofeeSandbox` (sandbox-only HTTP adapter, strict provider correlation) and `cofeePaymentFoundation` (Firestore reservation/submission/settlement). Gateway I/O is outside transactions; only a server lookup can provide settlement evidence. Neither module is exported as a Firebase endpoint. See [design and limits](cofee-payment-foundation.md).

Stage 2 exposes `cofeeParticipantCheckout` authenticated callable, using an explicit sandbox edition and managed secret. The fee workspace calls it through a typed payment service; the pinned SDK opens only sandbox checkout and signals a status recheck. No callback-driven settlement or direct client order reads/writes.


The sandbox callable adds an admin-owner-only recover action: exact reference lookup precedes a one-time transactional submission claim; existing provider orders use normal reconciliation.


The pinned Cofee SDK owns retryable overlay failures; Tarang waits until the SDK removes the overlay or a user dismisses it before terminal failure verification. SDK open failures and verified success/dismiss remain handled once; cleanup on route exit does not settle an order.
