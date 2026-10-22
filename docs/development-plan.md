# Development plan

1. **Foundation (complete):** TypeScript/Vite/Tailwind, feature structure, route shells, Firebase client, environment templates, emulators, deny-by-default rules and documentation.
2. **Phase 1A global identity (implemented):** Firebase phone OTP, reCAPTCHA, session restoration, `users/{uid}`, profile completion, account-status blocking, logout, route guards and minimum owner-only rules. Production Firebase configuration and manual acceptance remain deployment activities.
3. **Phase 1B foundations (complete):** admin-managed editions, forward-only lifecycle validation, Company Master, normalized duplicate prevention, claim-gated rules and professional admin UI.
4. **Phase 1C.1 security-first data foundation (complete):** production membership/company-request/participant-identity contracts, pure validation, client-denied mutation boundaries and emulator rule coverage.
5. **Phase 1C.2A existing-company join backend (complete):** Functions v2 TypeScript foundation, authenticated `joinEdition`, trusted eligibility checks, transactional Tarang ID allocation, atomic membership creation, idempotency and emulator-backed concurrency tests.
6. **Phase 1C.2B.1 Other Company submission/withdrawal (complete):** trusted authenticated submission, deterministic pending reservation, participant withdrawal, preserved history, direct-join coordination and emulator-backed race coverage.
7. **Phase 1C.2B.2 admin resolution backend (complete):** admin-claim approval/rejection, Company Master mapping/creation, global normalized-name reservation, shared membership/identifier allocation, immutable decision audit and emulator-backed race coverage. No request-resolution UI is included.
8. **Phase 1C.3A edition discovery and registration entry (complete):** public-only edition discovery/details, featured-edition presentation, lifecycle registration states, validated authentication return, exact own-membership reads and a no-write Phase 1C.3B boundary.
9. **Phase 1C.4A premium public design system (complete):** Season 04 brochure-informed tokens, responsive public shell, optimized organizer-supplied photography, homepage/discovery/detail redesign, registration-entry presentation and accessible media fallbacks. No domain, authorization or backend behavior changes.
10. **Phase 1C.4B Season 4 preview readiness (implemented, pending review):** reviewed future admin configuration for `tarang-2027`, generated-ID routing verification, nullable-date fallbacks and lifecycle-controlled public/featured/registration presentation. No Firebase edition is created or modified.
11. **Phase 1C.3B participant registration integration (implemented, pending review):** active Company Master discovery, confirmed existing-company join, authoritative membership confirmation, Other Company submission/pending/withdrawal states, stale-response protection and client regression coverage. Production use still requires the reviewed Functions, rules, indexes, Auth and edition configuration to be deployed and verified.
12. **Later Phase 1C admin surfaces:** company-request resolution UI remains separately reviewed work.
13. **Edition configuration:** machine-readable eligibility dimensions and edition company participation after their rules are approved; individual/group event types and live/submission/hybrid modes are already part of Module A.
14. **Registration and operations:** Module B participant individual/group registration is implemented locally and awaiting review/deployment. Company workflows, payment settlement, volunteer verification and chest allocation remain later secured slices.
15. **Judging and results:** assignments/anonymity, controlled final entry, audit/correction and scoring after TBD decisions resolve.
16. **Deferred:** payments, WhatsApp, certificate rendering and optional QR each require separate design review.

Every milestone must pass lint, TypeScript, build and relevant automated/emulator tests. Staging validation precedes production.
