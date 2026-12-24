# Development plan

Current milestone (2026-12-15): registration MVP foundation and admin improvements are in develop. Company Master bulk CSV import is merged by commit ancestry; on 2026-12-15 the product owner reported successful hosted bulk import. Exact created/skipped/failed counts and automated security verification remain pending. The product owner reports mobile OTP, admin access, Season 4 creation and Tarang ID configuration completed in tarang-website. Payment-order creation and settlement remain pending. See [use cases](use-cases.md) for acceptance coverage.

1. **Foundation (complete):** TypeScript/Vite/Tailwind, feature structure, route shells, Firebase client, environment templates, emulators, deny-by-default rules and documentation.
2. **Phase 1A global identity (implemented):** Firebase phone OTP, reCAPTCHA, session restoration, `users/{uid}`, profile completion, account-status blocking, logout, route guards and minimum owner-only rules. Production Firebase configuration and manual acceptance remain deployment activities.
3. **Phase 1B foundations (complete):** admin-managed editions, forward-only lifecycle validation, Company Master, normalized duplicate prevention, claim-gated rules and professional admin UI.
4. **Phase 1C.1 security-first data foundation (complete):** production membership/company-request/participant-identity contracts, pure validation, client-denied mutation boundaries and emulator rule coverage.
5. **Phase 1C.2A existing-company join backend (complete):** Functions v2 TypeScript foundation, authenticated `joinEdition`, trusted eligibility checks, transactional Tarang ID allocation, atomic membership creation, idempotency and emulator-backed concurrency tests.
6. **Phase 1C.2B.1 Other Company submission/withdrawal (complete):** trusted authenticated submission, deterministic pending reservation, participant withdrawal, preserved history, direct-join coordination and emulator-backed race coverage.
7. **Phase 1C.2B.2 admin resolution backend (complete):** admin-claim approval/rejection, Company Master mapping/creation, global normalized-name reservation, shared membership/identifier allocation, immutable decision audit and emulator-backed race coverage. The initial backend slice excluded request-resolution UI; a later admin screen is implemented.
8. **Phase 1C.3A edition discovery and registration entry (complete):** public-only edition discovery/details, featured-edition presentation, lifecycle registration states, validated authentication return, exact own-membership reads and a no-write Phase 1C.3B boundary.
9. **Phase 1C.4A premium public design system (complete):** Season 04 brochure-informed tokens, responsive public shell, optimized organizer-supplied photography, homepage/discovery/detail redesign, registration-entry presentation and accessible media fallbacks. No domain, authorization or backend behavior changes.
10. **Phase 1C.4B Season 4 preview readiness (implemented, pending review):** reviewed future admin configuration for `tarang-2027`, generated-ID routing verification, nullable-date fallbacks and lifecycle-controlled public/featured/registration presentation. The original slice did not create Firebase records; Season 4 creation has since been reported by the product owner.
11. **Phase 1C.3B participant registration integration (implemented, pending review):** active Company Master discovery, confirmed existing-company join, authoritative membership confirmation, Other Company submission/pending/withdrawal states, stale-response protection and client regression coverage. Production use still requires the reviewed Functions, rules, indexes, Auth and edition configuration to be deployed and verified.
12. **Phase 1C admin surfaces (implemented):** company-request resolution UI and edition-specific Tarang ID configuration.
13. **Edition configuration:** machine-readable eligibility dimensions and edition company participation after their rules are approved; individual/group event types and live/submission/hybrid modes are already part of Module A.
14. **Registration and operations:** Module B participant individual/group registration is committed; participant cart and read-only consolidated checkout are implemented in develop. Module C Company/HR bulk registration is implemented with a reviewed maximum of 10 entries/100 participant slots per atomic submission; larger staged batches and all payment settlement remain later secured slices. Volunteer verification and chest allocation are also deferred.
15. **Judging and results:** assignments/anonymity, controlled final entry, audit/correction and scoring after TBD decisions resolve.
16. **Deferred:** payments, WhatsApp, certificate rendering and optional QR each require separate design review.

Every milestone must pass lint, TypeScript, build and relevant automated/emulator tests. Staging validation precedes production.

## Current delivery and acceptance ledger

| Area | Code status | Hosted acceptance |
| --- | --- | --- |
| Firebase testing target tarang-website (PR #4) | Implemented | Login reported working |
| Admin edition and identity configuration (PR #5) | Merged | Owner reports Season 4 and ID configuration complete |
| Company request admin resolution | Implemented | Pending |
| Company Master bulk import (PR #6) | Merged (feature commits included in develop) | Owner reports import completed on 2026-12-15; exact counts unverified |
| Kerala IT company directory | Initial 350-row candidate CSV prepared; full coverage and alias/eligibility review remain pending | Initial import reported complete; exact imported count unverified |
| Participant individual/group entry | Implemented | Pending |
| Edition-wide five-solo-event limit | Separate feature branch; inclusion in develop not verified | Pending; release blocker |
| Participant cart (PR #2) | Merged | Pending |
| Consolidated checkout quote (PR #3) | Merged | Pending |
| HR portal and bulk registration | Implemented | Pending |
| Persistent payment orders, gateway, settlement | Stage 1 internal sandbox foundation on feature branch; public checkout pending | Disabled |
| Volunteer, judging, results, certificates, leaderboard, WhatsApp, QR | Later slices; verify each implementation independently | Pending |

Hosted testing is performed against https://tarang-website.web.app. User-reported success is not equivalent to automated test or security approval. This documentation update does not run tests, deploy code, or verify Firebase records. Keep public registration closed until the relevant release prerequisites and negative tests pass.

### Bulk event administration (feature branch)
CSV draft import, server preview, category filter and selected publication implemented on feature/event-master-bulk-import; PR review, compilation, automated and hosted acceptance pending. Bulk fee changes and copy-from-edition remain pending. Actual Season 4 event data must be supplied/reviewed before import. See UC-13.

### Event master follow-up
Draft override and CSV export implemented on feature/event-master-upsert-export, pending review, build, tests and hosted acceptance. Remaining registration design work: optional/unbounded group size with safe operational bounds, shared cross-event company quotas, gender eligibility with verified profile data, and participant/model roles. These require coordinated participant and HR validation, consent, counters, expiry and scoring; no provisional rules are activated. Copy previous edition remains pending.

### Registration rule extension — optional group maximum
Implemented on feature/event-unbounded-group-size; review, compile, automated integration and hosted acceptance pending. Existing direct group 50-person and HR 100-slot batch technical limits remain. Gender eligibility, shared cross-event company quotas and participant/model roles still require implementation. See UC-14. Do not open registration before all required eligibility and quota rules are enforced.

### Gender eligibility extension
Implemented on feature/event-gender-eligibility; compile, tests, review and hosted acceptance pending. Optional event rule, private edition-category administration and trusted participant/HR enforcement. Organizer-confirmed category by UID is an initial implementation decision, not a finalized verification policy. Participant-facing request/correction and retention process remain pending. Shared cross-event quota and model/assistant roles remain pending. See UC-15.

### Supporting model roles
Initial individual-event model consent and separate assignments implemented on feature/event-model-roles. UC-17; compile/test/review/hosted acceptance pending. One same-company model with Tarang ID is a provisional policy; certificates, assignment visibility, replacement, finalized-entry revocation and retention remain open. Shared quota PR #13 is separate; reconcile overlapping files and validate both after merging. Public registration remains closed.
### Shared company quotas
Implementation on feature/shared-company-event-quota, review/build/integration/hosted checks pending. UC-16. Configure shared limits separately in event builder after draft import. Model roles remain pending.

### Hosted event import acceptance — 2026-12-15
Product owner reports successful Season 4 draft event import on tarang-website after resolving the preview request interruption. The prepared source CSV contains 114 rows; actual created/updated/skipped counts have not been independently verified. Draft import is owner-reported working; publication, CSV override/export regression, shared quota configuration, gender/model consent and participant/HR registration acceptance remain pending. Review provisional participant counts, fees (INR 1 individual / INR 2 group), classification, eligibility, rules, judging criteria, dates, venue and prizes before publication. No automated validation, production approval or additional database changes are implied.

### Registration-ready publication
Feature branch feature/registration-ready-publication separates publication from operational readiness; bulk readiness summary and individual operational editing implemented. Build, automated tests and hosted acceptance pending. Execution lifecycle gate, post-publication rules editing and bulk operational updates remain pending. Shared quota UI owner reports working after deployment; enforcement remains unverified. UC-18.

### Controlled test edition access
Initial code on feature/controlled-test-edition-access: private immutable test flag, UID grant/revoke panel, Firestore read restrictions and callable access guards. UC-19. Compile, full security/rules integration, route compatibility and hosted acceptance pending; do not open test registration before these checks. Tester directory/phone lookup, reports exclusion and clone edition are follow-ups. Owner previously reports 14 Season 4 publications and shared quota working.

### BUG-001 — Edition solo registration limit
Hosted test: 9/10 individual acceptance cases passed; sixth solo registration incorrectly succeeded. Fix branch fix/edition-solo-registration-limit adds shared trusted transactional guard for direct creation and HR batch submission. Existing records counted without migration. Tests added, not executed. Deployment and hosted retest pending; release blocker remains until verified.

### Participant event explorer UX
Feature branch feature/participant-event-explorer: searchable/filterable event cards, inline confirmation for ordinary single-entry solo events, active solo usage and cart summary, direct group/model registration routes, return navigation. UC-20. Unit tests added; compile, automated tests, responsive and hosted acceptance pending.

### Festival registration experience
48-hour payment reservation policy and professional event-card/registration wording implemented on feature/festival-registration-experience. Existing timestamps unchanged; group/HR consent duration unchanged. Tests updated; build and hosted acceptance pending.

### Editorial event catalogue
Owner supplied hosted screenshot showing oversized repeated cards and header overlap. Feature branch feature/editorial-event-catalog introduces compact event cards, original discipline marks, restrained typography, secondary fee, independent registration status/action, compact header and non-sticky catalogue navigation. Tests added; build and hosted responsive checks pending.

### Compact programme toolbar
Feature branch feature/compact-programme-toolbar reduces filter height, adds responsive grid/list layouts and consolidates missing event details. UC-20; build, tests and hosted responsive acceptance pending.

### Grid-only event explorer
Owner requested removal of list layout and view-switch controls. Responsive grid and compact toolbar retained. Feature fix on fix/grid-only-event-explorer; validation and deployment pending.

### Coordinator-led group registration
Initial implementation on feature/coordinator-group-roster. Direct participant groups can reserve with zero additional members; separate private roster, member CRUD and revision checks. Existing invitation and HR flows preserved. Automated build/tests and hosted acceptance pending. Final organizer roster verification, cross-registration employee identity limits, configurable roster deadline, reports/certificates integration remain release blockers for operational participation.

### Participant dashboard
UC-21 owner-reported hosted functional acceptance: 15/15 passed (zero-member entry, listing, single fee, 48-hour hold, member CRUD, validation, independent solo quota, privacy, withdrawal). Automated integration/security/concurrency and final organizer verification remain pending.
UC-22 participant dashboard implemented on feature/participant-dashboard: edition selector, membership, registration counts, fee summary/deadline, incomplete roster and invitation actions, confirmed upcoming schedules and profile. Build/tests/hosted acceptance pending.

### Dashboard test edition discovery fix
Authorized private test editions now discovered via listMyTestEditions callable and existing protected edition reads. Fix branch fix/dashboard-test-edition-discovery; tests and deployment pending.

### Test edition visibility across public surfaces
Home and Editions pages now render a separate authorized test edition section for signed-in testers, reusing listMyTestEditions discovery. Public hero/archive unchanged. Validation pending.

### Admin registration directory (UC-23)
Initial read-only directory on feature/admin-registration-directory. Edition-scoped paged reads, statistics, search/filters, CSV and on-demand private roster inspection. Build, tests, emulator authorization and hosted acceptance pending. Organizer verification workflow and independent roster deadlines remain future work.

### Event-specific admin registrations
UC-23 event selector, direct event list/edit shortcuts, scoped totals, filters and CSV added on feature/event-specific-admin-registrations. Validation pending.

### Company / HR workspace — Phase 1 (UC-24)
Owner prioritizes HR portal over group member verification. Direct coordinator-led group registration does not require organizer verification before registration or payment; operational eligibility/identity checks may occur on event day through future volunteer workflows. HR workspace branch feature/company-hr-workspace adds navigation, authorized test edition discovery, company-scoped tabs/statistics, employee search, multi-employee solo selection, batch details and consolidated fee summary. Existing HR identity/consent rules retained. Phase 2 manual employee onboarding without Tarang accounts, identity reconciliation and quota enforcement, partial HR group rosters, employee-initiated company sponsorship, company-wide independent registration reporting and actual payment settlement remain pending. Build/tests and hosted acceptance pending.

### HR workspace access regression (UC-24)
Approved account workspace loading depends on a collection-group index for roleAssignments (editionId, userId), now declared in the index configuration. The UI separates event-list failures from portal authorization, provides retry, and requires a non-null company role. Fix implemented on a separate branch; build, tests, index deployment and hosted approval-to-workspace acceptance pending.

### Company directory and event registration reporting (UC-24)
Adds read-only paginated company-linked edition membership and actual event entry directory for approved HR accounts. Includes existing independent registration and account owner without requiring invitation; no automatic associate verification or HR payment transfer. Implementation on feature branch, tests/build/deployment/hosted acceptance pending.

### Expired registration visibility (UC-18/UC-24 and admin registration directory)
Owner decision: hide stored EXPIRED registrations and expired HR batches from all current registration views and counts/exports. Implemented display/read filtering; persisted records and expiry mutation rules unchanged. Automated validation and hosted acceptance pending.

### Company HR Phase 2A — employee roster (UC-25)
Manual employee addition and 100-row CSV import, private paginated company roster, transactional employee-number/mobile reservations, idempotent identical retries, explicit existing same-company Tarang account link using verified matching mobile. Accountless records do not create auth/profile/membership or register events. Next: reviewed identity/quota reconciliation design, accountless event registration, partial HR groups and sponsorship. Code proposed on feature branch; validation and hosted acceptance pending. Native XLSX, correction/removal, cross-edition reuse and self-service account claiming deferred.

## HR roster registration and mobile account linking

HR can submit up to 10 event entries (100 participant selections) in one transaction, using roster records rather than requiring existing Tarang accounts. The existing consent workflow remains available. Accountless employees receive reserved edition IDs and active entries are automatically mapped after verified phone login/profile completion. Preserve fees, capacities, shared quotas and five-solo limit. No payment gateway or event-day verification change in this phase. Review and test before deployment.

## UI stabilization — shared notifications

Implemented frontend-only application-wide action toasts across participant registration and roster, HR roster/workspace, admin configuration/company/event actions and authentication service errors. Keep inline validation and persistent load/access/business states. No Cloud Functions, Firestore rules or payment behavior changed. Provider and company workspace integration tests added; local lint/typecheck/build/browser verification pending because the working checkout is unavailable.

### Profile and registration reliability follow-up (draft PR #39)
- Implemented on feature branch: mandatory email/gender, legacy-profile completion, profile-based restricted-event eligibility with admin override, optional HR roster gender, private lifecycle email-intent queue.
- Pending: automated build/lint/unit/emulator validation, review/merge, coordinated staging deployment and responsive browser acceptance.
- Deferred by product owner: transactional email provider, sender configuration, email ownership verification and delivery worker. Group member verification remains deferred to event day.

### Participant UX refinement — registration-first dashboard
Feature branch: festival-inspired participant visual refresh, succinct edition navigation, mobile registration list/cards and fee summary below the registration overview and schedule; remove decorative arrow characters from action labels across roles. Fix existing checkout toast hook scope in the cart workspace. Backend, Rules, payment availability and eligibility policies unchanged. Automated UI regressions added/updated; build/lint/typecheck and hosted responsive acceptance remain pending.

### Admin mobile UX refinement

Dedicated admin shell, live edition overview, shared edition navigation, responsive directory records, event search, collapsible advanced controls, and inline registration detail. Presentation-only change: existing authorization, publication confirmation, registration visibility and data operations remain intact. Verify mobile and desktop before promotion.

### Desktop and cross-viewport UX refinement

Responsive presentation implemented for shared workspace width, admin navigation and directories, participant dashboard/entry and fee views, event explorer and company/HR dashboards and lists. Mobile card pattern preserved. Full application lint/typecheck/build and hosted visual acceptance at all reference widths remain release gates. No backend or authorization changes.

### Edition-first admin registration navigation

Registration management lives at `/admin/editions/:editionId/registrations` with optional `event` query. Legacy scoped bookmarks redirect to this route, unscoped bookmarks to Editions. Remove the separate global menu and redundant edition selector; tighten mobile header and edition list. Existing client services, expired filtering and authorization unchanged. Full build and hosted visual acceptance remain release gates.

### Admin screenshot stabilization (PR #43 follow-up)
Compact edition settings, locked ID summary, date input sizing, event tools/status filters, company directory status filter/pagination, account decisions and registration summary. Tester access supports exact verified mobile or existing UID; admin account listing returns requester display name. Both expired registration and expired payment states are excluded from registration presentation; stored historical records remain unchanged. Full build, emulator and real iPhone/desktop acceptance pending.

### UC-18 publication test correction
The previous emulator expectation rejected drafts without judging criteria, contrary to the registration-ready publication policy. Replaced it with positive publication coverage, invalid stored registration constraints, locked draft lifecycle, and published operational edit/protected-field regression tests. No runtime behavior or deployment configuration changes. Full emulator rerun pending.

### Participant portal refinement (2026-12-21)
Feature branch `feature/participant-portal-refinement`: compact itemized Registration Fees, fixed IST deadlines, named confirmation dialog, withdrawal refresh/toasts, edition-scoped mobile navigation, compact welcome/edition cards and account menu. UC-10/11/20/21/22. Source audit confirms coordinator-only group entries do not require advance roster acceptance for fee review; legacy invitation and HR consent rules remain. No payment order, rules, Functions implementation, or role changes. Profile details are read-only; editing an already completed profile remains a separate workflow pending review. Hosted responsive and emulator acceptance remain pending; keep real payment off.

### Public homepage event showcase (2026-12-21)
Feature branch `feature/public-home-event-showcase`: anonymous homepage visitors can explore published events from public editions, with search, discipline and entry-type filters, progressive display and event-detail links. Read-only; private test editions and unpublished events excluded. Implementation pending PR review, automated results and hosted visual acceptance.

### Public test programme browsing (internal acceptance)
Branch `fix/public-test-event-showcase`: UC-19/UC-20 amended to allow anonymous read-only browsing of published events in registration-open test editions without changing tester grants, participant data or registration guards. Testing-project rules and Hosting rollout plus anonymous/revoked/authorized browser checks pending.

Validation: frontend lint/typecheck/build plus 262 tests passed; rules suite 50/55 (same five existing missing-parent-edition fixture failures); expanded test programme and grant-revocation regression passed independently. Hosted responsive and callable acceptance not run.

### Open-registration event publication fix
UC-08/13/18: allow reviewed existing drafts to publish in REGISTRATION_OPEN, including bulk. Draft editing/import and published registration settings remain protected; no grant or registration changes. Branch fix/publish-events-during-registration; review and test-project deployment pending.

Validation: 17/17 event administration emulator tests, focused direct-publication security test, frontend and Functions lint/typecheck/build passed. Full suites and hosted acceptance not rerun for this backend-only change.

### Shared public event explorer
UC-20/UC-19: replace the homepage event grid with an Explore Events link and compact introduction. The public /events directory selects a browsable edition (including open test editions) and reuses the existing card/filter explorer in view-only mode. Public detail routes preserve selection and filters. Joined participants continue using existing edition-specific routes. Hosted acceptance and deployment pending.

Validation: 263/263 frontend tests; lint, repository typecheck and build passed. Two focused catalogue rules tests passed; no rules changes. Direct app-project typecheck has pre-existing errors reproduced on develop (one obsolete test error removed). Local visual verification attempted but Chromium executable missing; hosted acceptance at 375/768/1024/1440 pending.

### Homepage category highlights
UC-20: visual Dance, Music and Fine Arts links use approved existing festival imagery and navigate to the view-only shared explorer with mapped category filters. No homepage event list and no backend changes. Review/deployment/hosted acceptance pending.

Validation: 264/264 frontend tests, lint, configured typecheck and build passed; two focused public catalogue rules tests passed. Local Chromium executable unavailable; visual acceptance at target widths remains pending. Existing photos are reused as ambience, not category-specific event photos.

### Compact dark festival homepage
Branch `feature/compact-dark-festival-home`, UC-20: retain approved hero photo, shorten the hero and homepage header, simplify category navigation with existing discipline marks, present authorized test editions on a dark surface and compact the gallery, edition discovery and footer. Remove unconfigured partnership and archive placeholders. Existing catalogue, edition discovery, authorization and registration behavior are preserved. No Firebase changes; Hosting-only rollout after review. Approved season-neutral logo and category-specific photography remain asset follow-ups. Hosted visual acceptance at 375/768/1024/1440 pending.

Validation: 268/268 frontend tests plus 2 focused footer tests, lint, configured typecheck and build passed. No security-rule or Functions changes; those suites were not rerun. Existing bundle-size warning remains. Local Chromium binary is unavailable, so target-width visual acceptance is pending.

### Signed-in registration from shared event explorer
Branch `fix/signed-in-event-explorer-registration`, UC-20/19: shared list and details now offer existing registration actions for authenticated joined participants, with server-verified test grants. Eligible nonmembers see Join edition; missing/revoked grants, failed verification and guests stay view-only. Existing event registration paths retain shared explorer edition/filter return. Regression tests for guest, signed-in, granted/ungranted, close state and return; no rules or Functions runtime changes. Review, Hosting-only testing deployment and hosted acceptance pending.

Validation: 279/279 frontend tests, repository lint/configured typecheck/build, Functions lint/typecheck, focused Firestore public/test membership rule test and two solo/coordinator-group grant/revocation callable emulator tests passed. Full emulator suites and hosted visual/OTP acceptance not rerun. Direct app-project typecheck retains unrelated baseline errors; generic bundle warning remains.

### Cofee payment Stage 1
Feature branch `feature/cofee-payment-foundation`: internal sandbox adapter, atomic participant order linkage, duplicate protection and verified settlement/reconciliation foundation. No externally reachable payment endpoint or SDK activation. See [Cofee foundation](cofee-payment-foundation.md); UC-12. HR and live gateway remain pending.

Stage 2 participant checkout added to the same PR #53 at owner request: sandbox callable and SDK integration, order status/resume, fee state and configuration gates. No live activation or deployment; actual sandbox credentials and end-to-end verification, background settlement, provider disable/refund and HR remain pending. See [Cofee integration](cofee-payment-foundation.md).

Cofee Stage 1–2 PR #53 merged; configuration handoff adds a disabled-by-default environment template and project-specific ignore rules. Actual local values and Secret Manager are separate from Git. Sandbox deployment and end-to-end transactions remain pending; production stays disabled.

Sandbox acceptance: participant-linked orders observed in testing, but provider verification/checkout opening remains unresolved. Added redacted gateway diagnostics and explicit pending feedback; no payment policy changes, no live enablement, no automatic resubmission. Await actual sandbox response evidence before changing the provider contract.


Sandbox-only one-time admin-owner recovery prepared on feature branch following missing provider order reports. Actual provider lookup, overlay and transaction verification remain pending; no live activation.


Mobile sandbox recording confirms checkout and QR rendering; premature failure callback closure identified in integration. Frontend-only overlay lifecycle regression fix, actual provider test and payment settlement still pending.
