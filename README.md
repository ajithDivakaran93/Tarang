# Tarang Festival Management Platform

Production foundation for the recurring Tarang festival platform, built with React, TypeScript, Vite, Tailwind CSS and Firebase.

## Setup

1. Run `npm install`.
2. Copy `.env.development.example` to `.env.development` and replace its Firebase placeholders.
3. Copy `.firebaserc.example` to `.firebaserc` and replace project IDs when using Firebase CLI.
4. Run `npm run emulators` and `npm run dev` in separate terminals.

## Local phone authentication

With `VITE_USE_FIREBASE_EMULATORS=true`, the web app connects to the Auth emulator at `127.0.0.1:9099` and Firestore at `127.0.0.1:8080`. Enter any valid-format Indian test number; no real SMS is sent. Read the generated verification code from the Auth emulator UI at `http://127.0.0.1:4000` and enter it in the app. The same UI shows the created Auth user and global Firestore profile.

For real Firebase projects, enable the Phone provider, configure authorized web domains, use the matching environment file, and leave `VITE_USE_FIREBASE_EMULATORS=false`. Firebase reCAPTCHA and abuse protection remain enabled.

## Local Phase 1B admin access

Admin routes and Firestore writes require a Firebase custom claim named `admin` with the boolean value `true`. For local development, first sign in through the phone flow, then use the Authentication emulator UI to edit that emulated user and set its custom claims JSON to `{ "admin": true }`. Sign out and sign in again so Firebase issues a refreshed token, then open `/admin`.

This is an emulator-only bootstrap step. Never add `isAdmin` to `users/{uid}` or expose claim assignment in client code. Production claim issuance must use a trusted Admin SDK environment; the final roleAssignments and audit workflow are TBD.

## Validation

- `npm run lint`
- `npm run typecheck`
- `npm run build`
- `npm test`
- `npm run test:rules`
- `npm run test:all`
- `npm run validate`

## Deployment

Firebase Hosting build, emulator, preview-channel, live-approval, rollback and custom-domain procedures are documented in [`docs/deployment.md`](docs/deployment.md). Hosting preview and live scripts always rebuild with an explicitly validated environment before deployment.

See `docs/` for architecture and product boundaries. Firebase data access belongs in services/repositories, not UI components.

## Documentation and handoff

Read [AGENTS.md](AGENTS.md) before changes. Maintain the [development plan](docs/development-plan.md), [use cases and acceptance criteria](docs/use-cases.md), and relevant feature, security and deployment documents in each feature PR. Hosted manual acceptance uses `tarang-website`; see the deployment runbook. Automated validation remains required before release.
