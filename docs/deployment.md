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

The SPA already connects to the Functions emulator at `127.0.0.1:5001` only when the development-only emulator flag is enabled. Phase 1C.2A adds no client caller or UI.

Functions deployment is not part of Hosting preview or live scripts. A future reviewed deployment must explicitly select the approved Firebase project and use a Functions-only command such as `firebase deploy --only functions`; it must not be combined with Hosting, Firestore, or Storage deployment by accident. Phase 1C.2A is not deployed as part of this milestone.
