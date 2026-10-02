# Development plan

1. **Foundation (current):** TypeScript/Vite/Tailwind, feature structure, route shells, Firebase client, environment templates, emulators, deny-by-default rules and documentation.
2. **Identity and authorization design:** review data paths, roles, claims versus membership checks, OTP abuse protection and rule tests; implement only after foundation approval.
3. **Edition and master data:** editions, global identity linkage, Company Master and edition company participation.
4. **Registration and operations:** participant/group registration, company workflows, volunteer verification and chest allocation, delivered as secured vertical slices.
5. **Judging and results:** assignments/anonymity, controlled final entry, audit/correction and scoring after TBD decisions resolve.
6. **Deferred:** payments, WhatsApp, certificate rendering and optional QR each require separate design review.

Every milestone must pass lint, TypeScript, build and relevant automated/emulator tests. Staging validation precedes production.
