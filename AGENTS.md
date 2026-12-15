# Tarang engineering rules

These rules apply permanently to the entire repository.

## Product invariants

- Tarang is recurring. Every edition is a first-class entity with isolated configuration and operational data.
- Global user identity persists across editions and remains separate from edition membership.
- Every edition-scoped record explicitly carries `editionId`; never use one mutable "current festival" document.
- Mobile number/OTP is primary authentication. Email is secondary. Google login is not required.
- Every edition participant has an edition-specific Tarang ID. Its format is TBD and must be configurable.
- Company Master is separate from edition-specific company participation. Company Portal access requires Tarang admin verification.
- Participants may register independently even when their company has portal access.
- Group-event entries contain participant lists. Do not require a team-name entity.
- Planned HR capabilities include invitation links, in-app bulk registration, verification and consolidated payments. Do not prematurely finalize their rules.
- Volunteers perform event-wise participant verification and chest-number allocation.
- Judges see only chest number/anonymous identifier where applicable. Judging is normally on paper; an authorized judge or coordinator enters final results later.
- Event configuration defines prize positions and points. Tied winners each receive full configured points. Group-event points apply once to the company/group entry, not per participant.
- Certificates are HTML/UI templates rendered to PDF on demand; generated PDFs are not stored.
- QR is optional. WhatsApp is in scope but deferred.

## Architecture and security

- Use React, TypeScript, Vite, Tailwind CSS, Firebase Authentication, Firestore, Cloud Functions, Storage and Emulator Suite.
- Keep UI free of direct Firestore business logic. Use feature services/repositories.
- Keep feature-specific code in `src/features/<feature>`; only genuinely shared code belongs in `src/shared` or `src/lib`.
- Enforce authorization in rules/backend, never only route guards.
- Run sensitive mutations and cross-record invariants in trusted backend code.
- Default new Firestore/Storage resources to no access until rules and emulator tests are reviewed.
- Never put secrets in `VITE_` variables; use managed backend secrets.
- Avoid premature abstractions and unnecessary dependencies.

## Permanent design-system rules

- The current Tarang visual system uses deep aubergine/purple foundations, vivid festival pink, selective electric cyan and warm lavender/off-white surfaces. Use the semantic tokens defined in `src/index.css` and exposed through Tailwind; do not scatter raw campaign or neutral color values through components.
- Campaign presentation must remain edition-aware. Never hardcode Season 4, 2027 or any future campaign into domain logic, and never make every edition inherit edition-specific artwork merely because it is bundled.
- Preserve a premium, contemporary arts-and-technology character through editorial hierarchy, generous whitespace, authentic approved festival photography and restrained depth. Avoid generic admin templates, excessive neon, gradients, shadows, rounded cards, animation or visual clutter.
- Use the official logo only through the shared `TarangLogo`/brand asset abstraction. Never redraw, typeset, distort or invent a replacement. Edition-specific text/artwork must remain configurable rather than becoming permanent global branding.
- Keep motion subtle, interaction-safe and based on opacity/transform where possible. Every animation must respect `prefers-reduced-motion`.
- Maintain WCAG-conscious contrast, semantic labels, keyboard access, visible focus states and touch targets around 44px or larger.
- Validate layouts at 375px, 768px, 1024px and 1440px. Prevent horizontal overflow, clipped branding/forms and unusable controls.
- Use brochure-derived photography only when supplied or approved by the organizer, optimize it for web delivery, include meaningful alternative text and provide resilient non-image fallbacks. Do not use full brochure pages as interface screenshots.
- Apply one shared system with role-aware emphasis: participant is welcoming and engaging; company is premium/professional; admin is polished and information-dense; volunteer is fast and touch-friendly; judge/coordinator is focused and low-distraction; public pages may be most expressive.

## Workflow

- Mark unresolved behavior `TBD`; never invent business rules.
- Keep development, staging and production Firebase projects separate and develop against emulators where practical.
- Add tests and security-rule tests with each implemented behavior.
- Run `npm run lint`, `npm run typecheck` and `npm run build` before completion.
- Do not implement authentication, payment, WhatsApp, certificate or result logic until its design/foundation is reviewed.

## Mandatory documentation and feature handoff

- Before changing code, read AGENTS.md, docs/development-plan.md, relevant domain/use-case documents, architecture, security and deployment guidance. Reconcile requirements with current code; mark conflicts and TBDs explicitly.
- Implement each feature or fix on a separate branch targeting develop. Update relevant Markdown in the same PR, not as an optional later task. Documentation-only changes also use a PR.
- Maintain docs/development-plan.md for milestone status, docs/use-cases.md for the cross-module use-case index and acceptance criteria, and the relevant feature documents for detailed workflows. Avoid duplicating entire specifications; link canonical details.
- Update architecture/data-model/security documents when interfaces, collections, indexes, roles, authorization, invariants or failure behavior change. Update deployment/runbook instructions when configuration, scripts, callable exports or rollout order change. Update README when developer onboarding changes.
- Record actor, goal, preconditions, main flow, alternate/error paths, data ownership, authorization, acceptance tests and unresolved decisions for new or changed use cases. For bug fixes, record affected use cases and regression criteria when relevant.
- Distinguish implemented, PR open, merged, deployed, browser-verified, automated-test verified and pending. Never claim tests or deployment passed without evidence. Record known limitations and any decisions not explicitly approved.
- Every PR description must summarize code, documentation, changed use cases, tests executed/not executed, deployment prerequisites and remaining risks. If no documentation/use-case change is applicable, explicitly state why.
- Hosted manual acceptance currently targets tarang-website; the product owner prefers browser testing there. This does not waive required automated/security checks for release readiness. Keep production approval safeguards and do not enable real payments or public registration prematurely.
