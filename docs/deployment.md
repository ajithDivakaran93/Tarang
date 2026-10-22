# Firebase Hosting deployment

Tarang uses standard Firebase Hosting for the Vite SPA. Hosting serves `dist`, applies an immutable one-year cache to Vite's hashed `/assets/**` files, prevents long-lived caching of the SPA shell, and rewrites unknown paths to `/index.html` for client-side routing.

## Firebase identity and environment boundary

The Firebase Web app requested as `tarang-website` is displayed in Firebase as **Tarang-Website**. Its verified Firebase project ID and current default Hosting site ID are both `tarang-83a37`. This project is the initial preview target only; it is not automatically approved as Tarang's production environment.

Development, preview/staging and production must continue to use deliberate environment files and separately approved Firebase projects. `VITE_` Firebase Web SDK values are public client configuration, not backend secrets, but they still must match the intended project. Backend secrets must never be placed in Vite environment files.

Copy `.env.preview.example` to the ignored `.env.preview.local` and replace every `TBD` value with the Firebase Web app configuration for the preview project. A deployable build requires `VITE_USE_FIREBASE_EMULATORS=false`. The Hosting validator refuses missing values, placeholders, project mismatches and emulator-enabled builds.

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

This rebuilds with the checked preview environment and deploys only Hosting content/config to channel `phase-1b-1` in project `tarang-83a37`. The channel expires after seven days. It does not deploy Firestore rules, Storage rules or Cloud Functions.

After deployment, verify the preview URL and direct refreshes for all documented routes. Add the preview Hosting domain to Firebase Authentication's authorized domains if Phone Authentication rejects the domain. Preview deployments use real Firebase services, so test data and admin claims must be managed intentionally.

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
