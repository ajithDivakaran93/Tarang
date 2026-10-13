# Architecture

Tarang is a React SPA backed by Firebase. The frontend is organized by product feature. Each feature may own pages, components, models, services and repositories. Shared UI/types live in `src/shared`; infrastructure adapters live in `src/lib`.

Public, authentication, participant, company portal, volunteer and judge/coordinator routes retain their existing boundaries. Phase 1B adds an admin workspace for editions and Company Master. Its route check improves UX, while Firebase custom claims and Firestore rules provide the actual authorization boundary.

## Dependency direction

```text
page/component -> feature service/use case -> repository -> Firebase SDK
                                           -> trusted backend function
```

Firebase SDK calls do not belong in UI components. Sensitive mutations and cross-record invariants belong in trusted backend functions, protected by data-layer rules.

Phase 1B uses feature services and Firestore repository adapters. Admin writes are claim-gated in rules. Normalized company duplicate checks currently run through the service/repository; a trusted-backend uniqueness reservation is still required before treating this as a race-free cross-record invariant in production.

Phase 1C.1 adds contracts and security boundaries. Phase 1C.2A adds the first trusted backend vertical slice: the `joinEdition` callable validates an authenticated participant and atomically allocates a Tarang ID plus membership for an existing active Company Master record. Company-request submission/resolution, UI and all Phase 1C.2B behavior remain absent.

## Cloud Functions boundary

The `functions/` directory is an independently compiled Node 22 TypeScript package using Firebase Functions v2 and the Admin SDK. Its exported callable is deliberately thin; `createJoinEditionHandler` owns the testable use case and accepts an Admin Firestore instance. Emulator integration tests invoke that same handler, so production transaction behavior is tested without real Firebase access or user accounts.

The backend reuses the Phase 1C.1 pure membership contracts and validators from `src/features/membership`. The Functions compiler emits those imported pure modules into its private build output; it does not import browser Firebase initialization or UI code. This focused sharing prevents identifier, membership and participant-identity policy validation from drifting without introducing a broader monorepo/package abstraction.

## Edition isolation

An edition is a durable first-class entity. Operational records carry `editionId` explicitly. Never infer scope from a mutable singleton. Global identity and Company Master remain outside edition membership/participation.

Edition-owned operational records use edition subcollections while retaining an explicit `editionId` field. For example, membership lives at `editions/{editionId}/memberships/{uid}`. This makes one membership per user/edition structural, keeps ordinary queries edition-scoped and allows authorized collection-group reporting later without creating a second source of truth. Every backend write must verify that the stored `editionId` matches its path. Cross-edition client reads are not implied by collection-group support.

Feature-owned production membership contracts live in `src/features/membership`. Shared domain types retain only genuinely shared identifiers and boundaries.

## Environments

Development, staging and production use separate Firebase projects and environment files. Local SDKs may connect to Emulator Suite. Cloud Functions source contains no project ID or production credentials; Firebase CLI project selection and the runtime environment determine the project.

The React SPA is delivered through standard Firebase Hosting. Hosting serves the Vite `dist` output and rewrites unknown URL paths to `/index.html`; React Router still owns navigation and route guards. Preview and live workflows rebuild from explicit Vite modes and may deploy Hosting only. Hosting configuration must never imply approval of a Firebase project as the production environment.
