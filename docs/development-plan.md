# Development plan

1. **Foundation (complete):** TypeScript/Vite/Tailwind, feature structure, route shells, Firebase client, environment templates, emulators, deny-by-default rules and documentation.
2. **Phase 1A global identity (implemented):** Firebase phone OTP, reCAPTCHA, session restoration, `users/{uid}`, profile completion, account-status blocking, logout, route guards and minimum owner-only rules. Production Firebase configuration and manual acceptance remain deployment activities.
3. **Phase 1B foundations (complete):** admin-managed editions, forward-only lifecycle validation, Company Master, normalized duplicate prevention, claim-gated rules and professional admin UI.
4. **Phase 1C.1 security-first data foundation (implemented, pending review):** production membership/company-request/participant-identity contracts, pure validation, client-denied mutation boundaries and emulator rule coverage. No join, request, allocation or UI workflow is implemented.
5. **Later Phase 1C (not started):** trusted backend company-request submission/resolution, Tarang ID allocation, membership creation and participant/admin UI delivered only after the Phase 1C.1 foundation is approved.
6. **Edition configuration:** event types, eligibility and edition company participation after their rules are approved.
7. **Registration and operations:** participant/group registration, company workflows, volunteer verification and chest allocation, delivered as secured vertical slices.
8. **Judging and results:** assignments/anonymity, controlled final entry, audit/correction and scoring after TBD decisions resolve.
9. **Deferred:** payments, WhatsApp, certificate rendering and optional QR each require separate design review.

Every milestone must pass lint, TypeScript, build and relevant automated/emulator tests. Staging validation precedes production.
