# Architecture

Tarang is a React SPA backed by Firebase. The frontend is organized by product feature. Each feature may own pages, components, models, services and repositories. Shared UI/types live in `src/shared`; infrastructure adapters live in `src/lib`.

The public, authentication, participant, company, volunteer, judge/coordinator and admin routes are layout shells only. They neither implement workflows nor provide authorization.

## Dependency direction

```text
page/component -> feature service/use case -> repository -> Firebase SDK
                                           -> trusted backend function
```

Firebase SDK calls do not belong in UI components. Sensitive mutations and cross-record invariants belong in trusted backend functions, protected by data-layer rules.

## Edition isolation

An edition is a durable first-class entity. Operational records carry `editionId` explicitly. Never infer scope from a mutable singleton. Global identity and Company Master remain outside edition membership/participation.

## Environments

Development, staging and production use separate Firebase projects and environment files. Local SDKs may connect to Emulator Suite. Backend source will be introduced with the first reviewed backend use case rather than speculatively.
