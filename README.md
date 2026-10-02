# Tarang Festival Management Platform

Production foundation for the recurring Tarang festival platform, built with React, TypeScript, Vite, Tailwind CSS and Firebase.

## Setup

1. Run `npm install`.
2. Copy `.env.development.example` to `.env.development` and replace its Firebase placeholders.
3. Copy `.firebaserc.example` to `.firebaserc` and replace project IDs when using Firebase CLI.
4. Run `npm run emulators` (Firebase CLI required) and `npm run dev`.

## Validation

- `npm run lint`
- `npm run typecheck`
- `npm run build`
- `npm run validate`

See `docs/` for architecture and product boundaries. Firebase data access belongs in services/repositories, not UI components.
