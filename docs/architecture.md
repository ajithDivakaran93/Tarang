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

Phase 1C.1 adds contracts and security boundaries only. Edition membership, company-request submission/resolution and Tarang ID allocation have no client write path. Their future cross-record mutations must run in trusted backend transactions.

## Edition isolation

An edition is a durable first-class entity. Operational records carry `editionId` explicitly. Never infer scope from a mutable singleton. Global identity and Company Master remain outside edition membership/participation.

Edition-owned operational records use edition subcollections while retaining an explicit `editionId` field. For example, membership lives at `editions/{editionId}/memberships/{uid}`. This makes one membership per user/edition structural, keeps ordinary queries edition-scoped and allows authorized collection-group reporting later without creating a second source of truth. Every backend write must verify that the stored `editionId` matches its path. Cross-edition client reads are not implied by collection-group support.

Feature-owned production membership contracts live in `src/features/membership`. Shared domain types retain only genuinely shared identifiers and boundaries.

## Environments

Development, staging and production use separate Firebase projects and environment files. Local SDKs may connect to Emulator Suite. Backend source will be introduced with the first reviewed backend use case rather than speculatively.

The React SPA is delivered through standard Firebase Hosting. Hosting serves the Vite `dist` output and rewrites unknown URL paths to `/index.html`; React Router still owns navigation and route guards. Preview and live workflows rebuild from explicit Vite modes and may deploy Hosting only. Hosting configuration must never imply approval of a Firebase project as the production environment.
