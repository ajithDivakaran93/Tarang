# Development plan

1. **Foundation (complete):** TypeScript/Vite/Tailwind, feature structure, route shells, Firebase client, environment templates, emulators, deny-by-default rules and documentation.
2. **Phase 1A global identity (implemented):** Firebase phone OTP, reCAPTCHA, session restoration, `users/{uid}`, profile completion, account-status blocking, logout, route guards and minimum owner-only rules. Production Firebase configuration and manual acceptance remain deployment activities.
3. **Phase 1B foundations (complete):** admin-managed editions, forward-only lifecycle validation, Company Master, normalized duplicate prevention, claim-gated rules and professional admin UI.
4. **Phase 1C.1 security-first data foundation (complete):** production membership/company-request/participant-identity contracts, pure validation, client-denied mutation boundaries and emulator rule coverage.
5. **Phase 1C.2A existing-company join backend (implemented, pending review):** Functions v2 TypeScript foundation, authenticated `joinEdition`, trusted eligibility checks, transactional Tarang ID allocation, atomic membership creation, idempotency and emulator-backed concurrency tests. No UI or company-request behavior is included.
6. **Phase 1C.2B (not started):** Other-company request submission/resolution and its reviewed backend/admin/participant surfaces. Participant discovery and direct-join UI also remain later reviewed work.
7. **Edition configuration:** event types, eligibility and edition company participation after their rules are approved.
8. **Registration and operations:** participant/group registration, company workflows, volunteer verification and chest allocation, delivered as secured vertical slices.
9. **Judging and results:** assignments/anonymity, controlled final entry, audit/correction and scoring after TBD decisions resolve.
10. **Deferred:** payments, WhatsApp, certificate rendering and optional QR each require separate design review.

Every milestone must pass lint, TypeScript, build and relevant automated/emulator tests. Staging validation precedes production.
