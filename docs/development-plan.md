# Development plan

1. **Foundation (complete):** TypeScript/Vite/Tailwind, feature structure, route shells, Firebase client, environment templates, emulators, deny-by-default rules and documentation.
2. **Phase 1A global identity (implemented):** Firebase phone OTP, reCAPTCHA, session restoration, `users/{uid}`, profile completion, account-status blocking, logout, route guards and minimum owner-only rules. Production Firebase configuration and manual acceptance remain deployment activities.
3. **Phase 1B (not started):** TBD and requires explicit review before development.
4. **Edition and master data:** editions, identity linkage, Company Master and edition company participation.
5. **Registration and operations:** participant/group registration, company workflows, volunteer verification and chest allocation, delivered as secured vertical slices.
6. **Judging and results:** assignments/anonymity, controlled final entry, audit/correction and scoring after TBD decisions resolve.
7. **Deferred:** payments, WhatsApp, certificate rendering and optional QR each require separate design review.

Every milestone must pass lint, TypeScript, build and relevant automated/emulator tests. Staging validation precedes production.
