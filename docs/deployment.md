# Firebase Hosting deployment

Tarang uses standard Firebase Hosting for the Vite SPA. Hosting serves `dist`, applies an immutable one-year cache to Vite's hashed `/assets/**` files, prevents long-lived caching of the SPA shell, and rewrites unknown paths to `/index.html` for client-side routing.

## Firebase identity and environment boundary

The Firebase Web app requested as `tarang-website` is displayed in Firebase as **Tarang-Website**. Its configured Firebase project ID and intended default Hosting site ID are both `tarang-website`. This project is the initial preview target only; it is not automatically approved as Tarang's production environment.

Development, preview/staging and production must continue to use deliberate environment files and separately approved Firebase projects. `VITE_` Firebase Web SDK values are public client configuration, not backend secrets, but they still must match the intended project. Backend secrets must never be placed in Vite environment files.

Copy `.env.preview.example` to the ignored `.env.preview.local`. The example contains the supplied public Web SDK configuration for the testing project. Analytics measurement ID is recorded for reference; Analytics initialization is not part of this change. A deployable build requires `VITE_USE_FIREBASE_EMULATORS=false`. The Hosting validator refuses missing values, placeholders, project mismatches and emulator-enabled builds.

## Build and verify

```powershell
npm run hosting:build:preview
```

This validates the preview environment, type-checks, runs Vite in `preview` mode, and verifies `dist/index.html`, the expected Firebase project, cache policies, absence of localhost emulator endpoints, and SPA fallback coverage for `/login`, `/profile`, `/participant`, `/admin`, `/admin/editions` and `/admin/companies`.

`npm run build` remains the generic Vite production-mode quality check. It is not a deployment command. Never deploy its output unless the production environment has been separately reviewed. Hosting deployment scripts always rebuild first with their explicit mode.

## Local Hosting Emulator

```powershell
npm run hosting:emulate
```

Open `http://127.0.0.1:5002`, then refresh each protected and nested route directly. The local Hosting Emulator serves the preview build, which deliberately uses the real preview Firebase project with emulator connections disabled. Do not use this workflow when offline or when live preview-project reads are undesirable.

Authentication and authorization do not move into Hosting. Firebase Auth restores the client session, React route guards prevent protected-content flashes, and Firestore rules/custom claims remain the data authorization boundary. A direct `/admin` refresh may download the SPA shell, but it cannot grant admin data access without a server-issued `admin: true` claim.

## Preview channel

```powershell
npm run hosting:deploy:preview
```

This rebuilds with the checked preview environment and deploys only Hosting content/config to channel `phase-1b-1` in project `tarang-website`. The channel expires after seven days. It does not deploy Firestore rules, Storage rules or Cloud Functions.

After deployment, verify the preview URL and direct refreshes for all documented routes. Add the preview Hosting domain to Firebase Authentication's authorized domains if Phone Authentication rejects the domain. Preview deployments use real Firebase services, so test data and admin claims must be managed intentionally.

## Browser testing on the default Hosting site

From PowerShell, after updating the branch and installing dependencies:

```powershell
Copy-Item .env.preview.example .env.preview.local -Force
npm run dev -- --mode preview
```

To deploy the validated preview build to the default testing site at https://tarang-website.web.app (no emulator required), stop the local server if desired and run:

```powershell
npm run hosting:deploy:testing
```

This updates the publicly accessible default Hosting site of the testing project only. Keep registration closed and use test accounts. It does not deploy backend resources. After confirming the Firebase account, billing, database, and migration prerequisites, explicitly deploy the reviewed backend with separate commands:

```powershell
npx firebase deploy --only firestore:indexes --project tarang-website
npx firebase deploy --only functions --project tarang-website
npx firebase deploy --only firestore:rules --project tarang-website
```

The production approval gate remains unchanged.

## Production release approval

Live deployment is deliberately blocked unless all of the following are true:

1. A production Firebase project and Web app have been explicitly approved.
2. An ignored `.env.production.local` contains that Web app's reviewed configuration with `VITE_USE_FIREBASE_EMULATORS=false`.
3. The approval variables both identify the approved project.

```powershell
$env:TARANG_FIREBASE_PROJECT_ID = 'approved-production-project-id'
$env:TARANG_HOSTING_LIVE_APPROVAL = 'approved-production-project-id'
npm run hosting:deploy:live
Remove-Item Env:TARANG_FIREBASE_PROJECT_ID
Remove-Item Env:TARANG_HOSTING_LIVE_APPROVAL
```

The live script rebuilds in production mode and runs `firebase deploy --only hosting`. It cannot deploy Firestore rules, Storage rules or Cloud Functions. Do not promote a preview or run the live command without product-owner approval.

## Rollback

For an approved production site, use Firebase Console → Hosting → Release history, choose the last known-good release and select **Rollback**. Confirm the restored version and its environment identity after rollback. Preview channels can instead be allowed to expire or deleted from the Hosting channel list; no live rollback is necessary.

## Custom domain

1. In Firebase Console, select the explicitly approved Hosting site and choose **Add custom domain**.
2. Verify ownership using the DNS record supplied by Firebase.
3. Add the required A/AAAA records and wait for certificate provisioning.
4. Add the final custom domain to Firebase Authentication's authorized domains before testing Phone Authentication.
5. Verify HTTPS, root navigation, direct SPA route refreshes, authentication, admin claim enforcement and cache headers.

DNS ownership, canonical host redirects, go-live timing and the final production project/site remain approval decisions.

## Cloud Functions local development

Install the root and Functions dependencies, then run the full Functions validation from the repository root:

```powershell
npm install
npm --prefix functions install
npm run functions:validate
```

`npm run test:functions` starts only the local Firestore Emulator with the demo project ID `demo-tarang-phase1c2a` and runs the `joinEdition`, `submitCompanyRequest` and `withdrawCompanyRequest` integration suites through the production transaction handlers. Demo project IDs prevent fallback to non-emulated Firebase services. No real users or production access are required.

For interactive local callable testing, start the configured Emulator Suite:

```powershell
npm run emulators
```

The SPA connects to the Functions emulator at `127.0.0.1:5001` only when the development-only emulator flag is enabled. Company Master mutation clients use the same configured Functions instance and explicit region as the other callable clients.

Functions deployment is not part of Hosting preview or live scripts. A reviewed deployment must explicitly select the approved Firebase project and use a Functions-only command such as `firebase deploy --only functions`; it must not be combined with Hosting, Firestore, or Storage deployment by accident. No Functions deployment is performed by this code milestone.

## Participant registration release prerequisites

Before enabling a public edition's `REGISTRATION_OPEN` lifecycle, verify in the exact target project that:

1. Firestore is the intended database and its deployed rules allow only the reviewed active-company query, owner membership read and owner company-request read while denying all direct protected writes.
2. The `us-central1` callables `joinEdition`, `submitCompanyRequest` and `withdrawCompanyRequest` are deployed from the matching reviewed commit. A Hosting-only release does not deploy them.
3. Firestore indexes match `firestore.indexes.json`; the participant pending-request query uses equality filters and does not introduce a speculative composite index.
4. Firebase Phone Authentication, authorized Hosting domains and reCAPTCHA behavior are verified for the target environment.
5. The edition is public and deliberately moved to `REGISTRATION_OPEN`, its participant identity policy is valid, and active Company Master data has completed the uniqueness-reservation migration.

Release validation must use emulator fixtures or dedicated non-production accounts first. Do not test by creating production memberships, Company Master records or company requests without an approved operational plan.

## Phase 1C.2B.2 Company Master migration

The callable exports and the web client explicitly target `us-central1`. Treat any future region change as a coordinated endpoint migration. Before the first Company Master callable release, audit production Company Master records for duplicate `normalizedName` values and resolve any duplicates deliberately; the backend will fail closed rather than guess which legacy record owns a name.

Use this reviewed rollout order for the first migration:

1. Deploy only the reviewed `us-central1` Functions and verify their health while the existing client remains live.
2. Begin a short announced Company Master administration maintenance window so no legacy writer is active during the boundary change.
3. Deploy the reviewed Firestore rules that deny direct Company Master writes.
4. Immediately deploy the callable-enabled Hosting client and verify create, rename and status changes plus mutation refresh behavior.
5. Confirm a cached legacy client receives `permission-denied` for direct writes, then end the maintenance window.

Do not deploy the callable-enabled client first while direct writes remain open: cached older clients could still bypass normalized-name reservations. The rules-first boundary intentionally makes old clients fail closed for the brief interval before Hosting is updated. Each deployment must use an explicit `--only functions`, `--only firestore:rules`, or `--only hosting` target; do not combine resources into one broad Firebase deployment. Roll back the client and Functions only together with a reviewed data/rules plan—loosening Company Master rules to restore legacy writes would reintroduce the uniqueness defect.

## Module B registration deployment prerequisites

Module B adds participant registration callables and the `expireEventRegistrationReservations` scheduled function in `us-central1`. Before enabling event entry, deploy and verify the reviewed `eventRegistrations.expiresAt` collection-group index, then the Functions, Rules and client from the same reviewed release. The scheduled function requires the billing and scheduler services expected by Functions v2. Verify expiry releases against non-production emulator/staging data. Paid event registration must remain unavailable until a separately reviewed provider, order-creation operation and signed settlement webhook exist.

## Recent admin callable releases

After reviewing and merging the matching feature PRs, validate code and deploy the relevant callable exports before Hosting. For participant identity configuration: `npx firebase deploy --only "functions:getParticipantIdentityConfiguration,functions:saveParticipantIdentityConfiguration" --project tarang-website`. For Company Master bulk import: `npx firebase deploy --only "functions:previewBulkCompanies,functions:importBulkCompanies" --project tarang-website`. Then run `npm run hosting:deploy:testing` and verify the affected admin workflows on the hosted testing site. This is not production approval. See [use cases](use-cases.md) for acceptance criteria.

### Bulk event administration
After merge and validation, deploy `npx firebase deploy --only "functions:previewBulkEvents,functions:importBulkEvents,functions:publishBulkEvents" --project tarang-website` before `npm run hosting:deploy:testing`. Test on a private edition with sample drafts, duplicate codes, unauthorized access and incomplete publication configuration. Do not open public registration for this test.

For bulk draft override deploy updated previewBulkEvents and importBulkEvents together before the matching Hosting build. Old clients with the previous request contract fail closed. Test on a private edition before actual import.

Deploy the updated event configuration, bulk preview/import/publication, participant registration and company portal/batch callables together before the matching Hosting build for nullable group maximum. Use a private test edition and validate finite/unlimited group handling and existing technical bounds before opening registration. Older clients may not present null correctly; coordinated rollout required.

### Gender eligibility rollout
Deploy setParticipantEligibility, event create/update/publish and bulk event callables, participant individual/group creation and group response, and company portal preview/create/update and batch submission/consent callables in a coordinated release before Hosting. Keep public registration closed until legacy compatibility, restricted eligibility, HR/participant enforcement, rule denial and privacy acceptance are verified. No migration is needed for legacy events or global users.

Supporting-model rollout: deploy grantModelConsent, event create/update/publish and bulk event callables, participant individual creation, company portal preview/create/update, batch submit and consent response before matching Hosting. Keep registration closed until consent, membership, legacy compatibility, CSV, cancellation and security tests pass. No database migration needed for legacy events.
Shared quota rollout: deploy saveSharedCompanyQuota, listSharedCompanyQuotas, createIndividualEventRegistration, respondToGroupEventRegistration and respondToCompanyRegistrationConsent before matching Hosting. Keep registration closed during rollout; test concurrent quota acquisitions and release on private fixtures before public opening.

Registration-ready publication requires coordinated deployment of all Functions and Hosting because shared event parsing and edition registration guards are used by multiple endpoints. Deploy Functions first, then matching Hosting while registration remains closed. Existing drafts need no migration or reimport. Verify a sample publication, public event reading, operational edit and protected registration fields before bulk publication.

Controlled test access requires a coordinated Functions, Firestore rules and Hosting deployment, with registration closed. Run full automated gates and authorization regression before creating/opening a test edition. Test anonymous, non-allowlisted, allowlisted and revoked users, including direct URLs and HR/model paths. Create a fresh test edition; do not convert Season 4. Export/import events and separately configure ID and quotas. No payment gateway enabled.

BUG-001 rollout: deploy createIndividualEventRegistration and submitCompanyBatch together while actual registration remains closed. No migration or Hosting deployment needed for backend guard. Retest using hosted test edition; old six entries remain, cancel enough to restore five or use a fresh authorized tester. Verify negative paths and concurrency through automated checks before release.

Participant explorer rollout is Hosting-only after BUG-001 backend deployment. Run frontend typecheck, lint, tests and build, then hosted manual acceptance at 375/768/1024/1440 widths. No schema/rules migration. Verify existing protected routes and restricted test edition behavior.

Festival registration experience rollout: deploy createIndividualEventRegistration, respondToGroupEventRegistration and respondToCompanyRegistrationConsent together before matching Hosting. Existing reservations keep their stored deadlines. Verify 48-hour timestamps, cancellation and expiry, and participant labels before release.

Editorial event catalogue is Hosting-only. Run lint/typecheck/tests/build and hosted checks at 375, 768, 1024 and 1440px; verify header scrolling, guidelines expansion, long titles, existing registrations, fee/status and protected form links. No Functions or rules change.

Compact programme toolbar is Hosting-only. Validate lint/typecheck/tests/build and hosted layout at 375, 768, 1024 and 1440px; test both views, search and clear filters, expanded guidelines and registration actions. No backend or rules deployment.

Grid-only explorer is Hosting-only. Verify old list URLs render the grid, no layout toggle appears, compact filters remain functional and mobile/desktop cards are usable. Run frontend validation before deployment.

Coordinator group rollout: deploy createCoordinatorGroupRegistration, getGroupRoster and updateGroupRoster, Firestore rules and matching Hosting after full build/tests and security regression. Keep actual registration closed during validation. Existing invitation-based groups remain readable; no migration. Test zero roster, adding/editing/removing later, expiry, quota/capacity races, unauthorized access and old HR paths. Do not treat roster completeness as organizer verification.

Participant dashboard is Hosting-only after coordinator group callables are deployed. Verify authorized test edition link, public edition selection, no membership, active/terminal entries, fees/deadline, incomplete roster, schedule error, and refresh at mobile/desktop widths. Run frontend validation before deployment.

Dashboard test discovery fix: deploy listMyTestEditions callable before Hosting. No migration or rules update required. Verify authorized, unauthorized and revoked tester cases and public fallback; run build and automated checks first.

Test edition Home/Edition visibility is Hosting-only after listMyTestEditions is deployed. Verify signed-in authorized tester, normal user, guest, revoked grant after reload and sign-out; public hero remains unchanged.

Admin directory rollout: deploy listAdminRegistrations and getAdminRegistrationRoster before Hosting. Existing rules unchanged. Validate frontend/functions build, unit and emulator authorization tests, edition isolation, pagination, private roster, exports and responsive hosted view before release.

Event-specific admin registration view is Hosting-only; existing listAdminRegistrations and getAdminRegistrationRoster required. Verify direct event links, zero-registration events, scoped counts/CSV and edition switching. No new backend or rules.

HR workspace Phase 1 is Hosting-only with existing company portal callables and listMyTestEditions deployed. Enable companyPortal feature flag on the test edition, grant tester access, complete company account approval and verified employee association. Validate build/unit tests, company/session isolation, multi-solo selection, group size, consent, draft and fee flow in hosted test edition. Existing payment gateway remains disabled.

### Company workspace approval-to-access fix
After reviewing and merging, run validation, then deploy `npx firebase deploy --only firestore:indexes --project tarang-website`. Wait for the `roleAssignments` collection-group composite index (editionId, userId) to be Ready in Firebase Console. Deploy matching frontend with `npm run hosting:deploy:testing`. No callable or rules change in this fix; existing getCompanyPortal and listMyTestEditions must already be deployed. Retest using the exact approved requester, same edition and active tester grant where applicable. Existing approval/role documents require no migration or reapproval. Emulator tests do not prove the hosted composite index is ready.

### Company member and event directory (UC-24)
After review and validation, deploy `npx firebase deploy --only functions:listCompanyDirectory --project tarang-website` before `npm run hosting:deploy:testing`. Existing company portal role index and functions must already be deployed. Query uses companyId equality and document-ID ordering (existing collection indexes); no new rules/index or data migration. Test approved requester with pre-existing independent entries, same-company participants without invites, event filter, pending/confirmed statuses and unauthorized/revoked/other-company requests; test pagination and company-switch isolation.

### Hide expired registration records
After reviewed merge and local validation, deploy `npx firebase deploy --only functions:listMyEventRegistrations,functions:listAdminRegistrations,functions:getAdminRegistrationRoster,functions:listCompanyDirectory,functions:getCompanyPortal --project tarang-website` before `npm run hosting:deploy:testing`. No new Firestore indexes/rules or migration. Retest mixed/expired-only registration records in participant, event-specific admin, company and CSV views; check expiry release and stored records remain intact. Reload the portal to reflect server-side expiry changes.

### HR Phase 2A employee roster
After review and validation, deploy `npx firebase deploy --only firestore:rules --project tarang-website` (tightens/document explicit existing deny), then `npx firebase deploy --only functions:listCompanyEmployees,functions:importCompanyEmployees,functions:linkCompanyEmployee --project tarang-website` before `npm run hosting:deploy:testing`. No indexes or migration. Retest authorized role, manual and CSV creation, normalized duplicate race, atomic conflict, pagination, matching/nonmatching/other-company account links, revoked access and rule denial. No accountless event registration or real payment enabled.

## HR roster registrations / phone mapping deployment

Validate frontend, functions and rules suites before deployment. Deploy firestore rules and changed existing guards, visibility projections and expiry scheduler BEFORE making `submitHrRosterBatch` available. Deploy `claimMyHrRegistrations` and `submitHrRosterBatch` next, then testing hosting. All existing functions may be deployed together if the new submit callable is deployed last. No migration or new composite index is required. Test an employee not yet registered, then OTP login with the same number; verify same registration and reserved ID, company payment responsibility, no duplicate quotas, and expiry visibility. For a private test edition grant access to the new account after profile completion, then refresh dashboard.

## Shared toast rollout (frontend only)

Run npm run lint, npm run typecheck, npm run test and npm run build; verify representative actions and persistent inline errors on mobile and desktop; then use npm run hosting:deploy:testing. No functions, Firestore rules, indexes, migrations or new dependencies needed.

### Gender/profile upgrade and email queue
Run `npm run validate`, `npm run test:rules`, and deploy the updated rules, all Functions (shared eligibility and user validators changed), and the hosting build together before accepting new registrations. Schedule a maintenance window to avoid temporary client/backend version mismatch. Three additional Functions, `queueSignupEmail`, `queueEditionJoinEmail`, and `queueRegistrationEmail`, require Firestore event trigger infrastructure. These enqueue intents only; no outgoing email, provider account, sender domain, email ownership verification workflow or SMTP credentials are configured. Inspect the private queue via trusted administrator tooling. Actual delivery is a separate deployment after provider and verification setup.

### Participant visual refresh deployment
After review and successful frontend lint, typecheck, test and build, deploy Hosting only with `npm run hosting:deploy:testing`. No Functions, Firestore Rules, indexes, migrations or secret changes are required. Verify authorized test edition with active/pending/free/group/HR entries at 375, 768, 1024 and 1440px, mobile navigation, no overflow, exact event actions and fees last. Keep real payments disabled. Roll back Hosting if a participant action regresses.

### Admin workspace UI refresh

Frontend-only change. Before deploying Hosting, run `npm run lint`, `npm run typecheck`, `npm test` and the appropriate Hosting build. Verify the admin shell at 320–430px and desktop, direct edition/event registration URLs, record actions, import/publication confirmation and authorized/denied access. No Functions, Firestore rules or indexes change.

### Desktop and mobile responsive refinement

Hosting-only rollout after `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass. Verify admin directory cards versus tables and both navigation levels, participant entries-before-fees order, company employee/registration and batch grids, forms and public pages at mobile and desktop widths. No Functions, rules, indexes or migrations changed.

### Edition-first admin UX refinement

Hosting-only after frontend lint, typecheck, test and build. Verify direct legacy registration links with and without edition/event, edition-level tabs, event-specific registration links and CSV scope; assess compact header and edition cards at 375, 768, 1024 and 1440px. No functions, indexes or rules changes.

### Admin screenshot stabilization deployment
Deploy updated `manageTestEditionAccess`, `listCompanyAccountsForAdmin`, `listAdminRegistrations`, `getAdminRegistrationRoster`, `listCompanyDirectory`, `listMyEventRegistrations`, and any other callable using `readVisibleRegistrationDocuments`, before deploying Hosting. Run Functions build and emulator tests, frontend lint/typecheck/build, check test-edition grant/revoke by mobile/UID, expired payment visibility, and visual acceptance at mobile/desktop widths. No rules changes or data migration.

### Participant portal refinement
Hosting-only after frontend lint, typecheck, unit tests and build pass, and checkout regression tests are reviewed. No callable implementation, rules, indexes or migrations changed. Before production, verify 375/768/1024/1440 layouts and native dialog keyboard/focus on testing Hosting, login and account menu, long event names, successful/failed withdrawal, updated fees/solo quota, coordinator-only paid group quote, public versus granted/revoked test editions, HR isolation. Payment remains disabled. Full emulator/security acceptance remains a release prerequisite.

### Homepage public programme
Hosting-only rollout after frontend lint, typecheck, tests and build. Existing public edition and published-event rules must already be deployed. Verify signed-out homepage, multiple public editions, draft/private/test exclusion, filters and details at 375/768/1024/1440px. Confirm registration still requires login. No Functions, rules, indexes, data or visibility flags are changed by this feature.

### Public test programme preview rollout
Testing project only: deploy reviewed Firestore rules first (`npx firebase deploy --only firestore:rules --project tarang-website`), then `npm run hosting:deploy:testing`. No Functions, index or data migration required. Confirm registration-open test editions are appropriate to expose (full published event and edition metadata, including test fees), then verify logged-out Home, catalogue and detail; drafts/private records denied, non-granted/revoked participants cannot join, granted testers can join. Close test registration to remove anonymous visibility. Do not deploy this rules exception to production without a separate review.

### Additional event publication during registration
After validation and merge, deploy both existing single/bulk publication callables to testing: `npx firebase deploy --only "functions:publishEditionEvent,functions:publishBulkEvents" --project tarang-website`. No Hosting, rules, index or migration changes are required. In an open test edition publish reviewed drafts, refresh guest catalogue, verify existing entries unchanged and invalid/closed publication rejected.

### Shared public event explorer rollout
Hosting-only after PR validation and merge: npm run hosting:deploy:testing. Existing public test-programme Firestore rules from PR #47 must already be deployed. No new rules, Functions or schema changes. Verify logged-out Home and navigation, public explorer and details (no register CTA), open test edition, search/return and member explorer registration at mobile and desktop widths.

Homepage category highlights are Hosting-only. After merge, verify three category links, empty/filter clear and details return, all-events CTA, and mobile/desktop sizing on the testing site. Existing test catalogue rules remain unchanged.

Cofee Stage 1 is an internal foundation only; no new deployable callable, gateway SDK, migration, rules change or secret provisioning. Do not enable checkout or configure live credentials. Before Stage 2, confirm documented provider behavior against the sandbox, use managed backend secrets, review recovery/cancellation and webhook verification, and run Functions/Rules tests. See [Cofee foundation](cofee-payment-foundation.md).

Stage 2 configuration and staged rollout: [Cofee payment foundation](cofee-payment-foundation.md#stage-2--participant-sandbox-checkout-pr-53). A new callable binds the managed sandbox API key secret; provision it securely before deploying that function, leave checkout disabled until explicit test approval. SDK version is pinned in lockfile. No production checkout or background reconciliation enabled.

### Cofee sandbox configuration handoff
After the Stage 1–2 merge, use the disabled-by-default template `functions/.env.sandbox.example` to prepare an ignored local `functions/.env.tarang-website` (or update the existing `functions/.env`). Follow [the Cofee configuration handoff](cofee-payment-foundation.md#sandbox-configuration-handoff-after-pr-53). Verify the managed secret exists, confirm the private test edition and sandbox branch, then enable the flag locally only for approved testing. Deploy `firebase deploy --only functions:cofeeParticipantCheckout --project tarang-website` before `npm run hosting:deploy:testing`. This configuration PR does not deploy or test a gateway payment.

### Cofee sandbox diagnostics and shared validator rollout
Deploy all Functions when changing the shared registration validator (including registration list, checkout review, admin registration and expiry readers); deploying only the payment callable can leave older readers unable to recognize linked payment orders. For this diagnostics-only adapter/callable and fees UI change, deploy `npx firebase deploy --only functions:cofeeParticipantCheckout --project tarang-website`, then `npm run hosting:deploy:testing`. Resume the existing order and inspect `npx firebase functions:log --only cofeeParticipantCheckout --project tarang-website --lines 50` for fixed gateway-stage warnings. No migration or security-rule change. Do not expose keys or raw provider payloads.


After review/merge, deploy cofeeParticipantCheckout and testing Hosting as above. For an unexpired admin-owned uncertain order, check the exact reference in Cofee sandbox, then use Recover missing sandbox order and confirm only if absent. Never use this for live payments or delete linked orders. If unsuccessful, check status and logs; do not repeat recovery.


Mobile Cofee overlay retry fix is Hosting-only after merge. No Functions configuration, secrets or Firestore rule changes. Retry the same pending order; check status before further attempts. Test QR/UPI on iOS and desktop; confirm retryable failure UI stays open and terminal failure returns to fees without duplicate payment.
