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

Phase 1C.1 adds contracts and security boundaries. Phase 1C.2A adds the first trusted backend vertical slice: the `joinEdition` callable validates an authenticated participant and atomically allocates a Tarang ID plus membership for an existing active Company Master record. Phase 1C.2B.1 adds trusted Other Company submission and participant withdrawal only; admin resolution, UI and later Phase 1C.2B behavior remain absent.

## Cloud Functions boundary

The `functions/` directory is an independently compiled Node 22 TypeScript package using Firebase Functions v2 and the Admin SDK. Its exported callables are deliberately thin; testable handlers accept an Admin Firestore instance. Emulator integration tests invoke those same handlers, so production transaction behavior is tested without real Firebase access or user accounts.

The backend reuses the Phase 1C.1 pure membership contracts and validators from `src/features/membership`. The Functions compiler emits those imported pure modules into its private build output; it does not import browser Firebase initialization or UI code. Shared backend validation keeps global-user, edition, membership and Company Master semantics aligned across `joinEdition`, `submitCompanyRequest` and `withdrawCompanyRequest` without introducing a broader monorepo/package abstraction.

`submitCompanyRequest` and `joinEdition` coordinate through the same deterministic edition/user reservation document and both run a bounded query for at most two `PENDING` requests before writing. This ensures a participant cannot atomically acquire membership while retaining a pending Other Company request. The reservation is the concurrency serialization point; the query is a fail-closed integrity check for orphaned or duplicate pending state, while terminal request documents remain the audit/history source. A missing, malformed or inconsistent reservation is never repaired implicitly and fails closed. All trusted writers that can create pending state must participate in this reservation protocol; a future audited recovery tool is required for legacy or out-of-band corruption.

## Edition isolation

An edition is a durable first-class entity. Operational records carry `editionId` explicitly. Never infer scope from a mutable singleton. Global identity and Company Master remain outside edition membership/participation.

Edition-owned operational records use edition subcollections while retaining an explicit `editionId` field. For example, membership lives at `editions/{editionId}/memberships/{uid}`. This makes one membership per user/edition structural, keeps ordinary queries edition-scoped and allows authorized collection-group reporting later without creating a second source of truth. Every backend write must verify that the stored `editionId` matches its path. Cross-edition client reads are not implied by collection-group support.

Feature-owned production membership contracts live in `src/features/membership`. Shared domain types retain only genuinely shared identifiers and boundaries.

## Environments

Development, staging and production use separate Firebase projects and environment files. Local SDKs may connect to Emulator Suite. Cloud Functions source contains no project ID or production credentials; Firebase CLI project selection and the runtime environment determine the project.

The React SPA is delivered through standard Firebase Hosting. Hosting serves the Vite `dist` output and rewrites unknown URL paths to `/index.html`; React Router still owns navigation and route guards. Preview and live workflows rebuild from explicit Vite modes and may deploy Hosting only. Hosting configuration must never imply approval of a Firebase project as the production environment.
