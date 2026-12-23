# Event Registration MVP

## Delivery slices

The event-registration MVP is intentionally split so each security boundary can be reviewed and deployed independently.

1. **Module A — event configuration and catalog:** edition-scoped event drafts, trusted admin mutations, publication validation and public published-event reads.
2. **Module B — participant entries (implemented locally; deployment pending review):** membership-backed individual/group entries, server-enforced lifecycle and configured limits, consent-based invitations and checkout preparation.
3. **Module C — Company Portal:** verified company access, authenticated associates, invitations, bulk entries and consolidated checkout preparation.
4. **Module D — payments:** provider-independent orders, signed webhook verification, idempotent settlement, receipts and reconciliation. Cofee has been selected; merchant configuration and activation remain TBD. See [Cofee Stage 1](cofee-payment-foundation.md).
5. **Module E — operations:** event-wise verification, volunteer workflows and chest-number allocation. Judge views continue to use anonymous identifiers where applicable.

No module trusts client-calculated fees, client-declared payment success or direct writes to protected operational collections.

Module C uses approved edition/company accounts plus explicit backend-owned roles. A batch draft stores server-revalidated item fees and a trusted total but deliberately creates no registration or capacity claim. Submission is bounded to 10 entries and 100 participant slots and atomically creates all registrations and consent requests. Every affected participant authenticates and responds for their own UID. Final consent revalidates the full batch, shares Module B counters and either confirms a free batch or creates one short-lived consolidated company-paid hold. A draft or consent-pending entry is never presented as successful registration or checkout.

## Module A data model

Events live at `editions/{editionId}/events/{eventId}` and carry both `id` and `editionId`. The Firestore document ID is generated; `code` is a stable, URL-safe edition-local identifier and remains immutable.

An event stores:

- identity: name, code and category;
- entry type: `INDIVIDUAL` or `GROUP` (group entries have participant lists later; no team-name entity);
- delivery mode: `LIVE`, `SUBMISSION` or `HYBRID`;
- description, rules and an organizer-authored eligibility statement;
- participant, company and capacity limits;
- trusted INR fee in paise;
- registration window, event schedule and venue;
- judging criteria and prize position/point configuration;
- `DRAFT` or `PUBLISHED` status and trusted timestamps.

`editions/{editionId}/eventCodeReservations/{code}` is backend-only. It serializes code allocation and detects legacy event documents that do not have a reservation. A missing reservation never causes an existing code to be treated as free.

## Trusted mutations

`createEditionEvent`, `updateEditionEvent` and `publishEditionEvent` are Functions v2 callables in `us-central1`. They require an authenticated token carrying the server-issued `admin: true` claim. All input fields are allowlisted and validated again on the server.

- Draft creation and editing are permitted while the parent edition is `DRAFT` or `CONFIGURATION`.
- Publication of reviewed existing drafts is permitted while the parent edition is `CONFIGURATION` or `REGISTRATION_OPEN`. Draft creation/editing/import remain locked after configuration.
- Published event configuration is immutable in this MVP. A controlled correction/versioning workflow is TBD.
- Event codes are immutable and unique within an edition.
- Direct client creates, updates and deletes are denied, including for admin clients.

Public clients may read only `PUBLISHED` events whose parent edition is public. Public list queries must constrain `status == "PUBLISHED"`; drafts and events under private editions remain indistinguishable from unavailable data.

## Registration boundary

Module A does not create event registrations. The public detail view shows registration availability only when the parent edition is public and `REGISTRATION_OPEN`, the event is published, and the event registration window contains the current time. It explicitly states that participant event entry follows in Module B.

Module B re-reads the user, edition, event, membership and counters inside trusted backend operations. It never trusts fees, company identity, capacity or success state sent by the browser.

## Module B registration model and workflow

Participant registrations live at `editions/{editionId}/eventRegistrations/{registrationId}`. They store explicit edition/event identity, immutable event/company snapshots, participant UID and Tarang-ID lists, initiator, origin, trusted INR fee, payment responsibility/order correlation, status, expiry and audit timestamps. Group entries are participant lists and never introduce team names.

Registration states are `PENDING_MEMBER_CONFIRMATION`, `PENDING_PAYMENT`, `CONFIRMED`, `CANCELLED`, `DECLINED` and `EXPIRED`. Payment states are `NOT_REQUIRED`, `NOT_STARTED`, `PENDING`, `PAID`, `FAILED` and `EXPIRED`. This phase never produces `PAID` from a browser action. Free entries confirm after every check and group consent. Paid entries stop at `PENDING_PAYMENT` until a future trusted settlement.

Any future payment webhook must re-read the registration inside its settlement transaction and may confirm only an unexpired `PENDING_PAYMENT` registration whose payment state is still `PENDING` and whose order correlation matches. `CANCELLED`, `DECLINED`, `EXPIRED` or otherwise terminal registrations must reject delayed settlement; a gateway success received after reservation release must enter reconciliation/refund handling instead of reclaiming capacity or confirming the entry. The expiry worker re-checks status and deadline transactionally, clears `expiresAt`, and therefore releases each hold at most once even when Scheduler retries the invocation.

Functions v2 callables in `us-central1` provide creation, group response, cancellation and owner listing. Exact Tarang IDs resolve group members without returning profiles. Every invited participant must authenticate and accept. Cross-company groups are unresolved, so the implementation fails closed and permits same-company groups only.

Backend-only idempotency documents and per-event, per-participant and per-company counters enforce retries, capacity and configured limits transactionally. New paid holds expire after 48 hours; incomplete group confirmation expires after 24 hours. A bounded scheduled worker transactionally rechecks and releases expired holds. These durations are explicit initial operational policy and may become configurable only after product review.

The single existing event fee is interpreted as the fee per registration entry. A different per-person/group fee policy requires an explicit event-schema decision. The organizer-authored `eligibility` text is displayed but is not machine-readable; automated age, gender or employment checks remain TBD and are not inferred from prose.

## Unresolved decisions

- Payment provider, merchant account, webhook secrets, refund policy and receipt numbering are TBD.
- Formal structured eligibility dimensions beyond the organizer-authored statement are TBD. Module B must not infer unapproved age/gender/employee rules.
- Published-event correction/versioning and cancellation policy are TBD.
- Submission artifact requirements, storage quotas and deadlines beyond the event window are TBD.
- Capacity waitlists, cross-event participation conflicts and per-category aggregate limits are TBD.
- Company Account verification, seven-day invitation expiry, batch submission, participant consent, capacity/expiry handling and consolidated checkout preparation are implemented in Module C. Staged batches above the atomic submission limit remain deferred.
- Payment provider, trusted order creation/settlement, retries and receipts remain Module D. Paid Module B entries therefore remain unconfirmed.

## Module D.2 — consolidated checkout preparation

The authenticated `prepareParticipantCheckout` callable accepts only an edition ID and 1–50 distinct registration IDs. It reads the active user, edition membership and registrations in one transaction, checks payer ownership, pending payment and consent state, and returns a server-calculated INR amount with the earliest reservation expiry. The deterministic quote ID is for review/correlation only, not an authorization token or a payment order. Quote creation performs no writes. The client may review the verified amount but cannot initiate payment yet.

The existing company batch preparation remains available through its separate company-authorized callable. Gateway order creation, atomic association with registrations, duplicate order prevention across overlapping selections, cancellation/expiry coordination, signed settlement and reconciliation remain mandatory before enabling payment. A future order creator must repeat authoritative validation within its own transaction; a previously returned quote is never sufficient to authorize payment. The 50-entry cap is an initial bounded checkout policy; it does not change event participation limits.

## Module A extension — bulk event administration
Admin event list supports category filtering, CSV upload, read-only server preview, confirmed draft import and confirmed selected publication. CSV supports the full existing event input, with INR fee converted to paise, explicit UTC ISO date strings, newline-delimited judging criteria and prize lines as position | label | points. Max 500 rows/2 MB per file; callable batches of 20. No automatic publication, no overwrites, no schema changes. Existing create/publish handlers revalidate lifecycle, input and code reservations for each row; independent row transactions permit partial completion. Duplicate identity is edition-local code, not display name. A fresh preview after interruption is required. Copy previous edition events and bulk fee changes are not implemented in this slice.

### Draft update and export extension
Bulk import supports CREATE, UPDATE and UPSERT with preview versions. Required fields replace values; blank optional fields preserve existing values. Audit records store actor, edition, event, before/after changes and server timestamp in eventImportAudit. Export includes all events in the current edition and excludes operational data. Published rows cannot be updated. No new registration rules are enabled by this change.

### Optional group maximum
The existing maxParticipants field accepts null for GROUP only. The admin form uses blank and CSV explicitly uses UNLIMITED; blank CSV maximum is rejected. Existing numeric values retain their meaning. The existing direct group cap of 50 including initiator and HR batch bounds remain technical constraints, not competition rules. No larger roster support is added. Participant and HR validation must enforce the minimum and any finite maximum.

### Structured gender-category eligibility
Optional genderEligibility is OPEN/MEN/WOMEN. Legacy missing rule means OPEN; omitted CSV field preserves existing draft rule on upsert, explicit OPEN clears restriction. CSV adds an optional final column and accepts the old header. Private edition participantEligibility records are organizer-confirmed competition categories, not a global gender identity profile. Restricted entries fail closed until matched; no changes to existing confirmed entries. The verification and correction procedure must be agreed before public registration.

### Supporting model roles
Optional modelRequired is individual-only; absent means false. CSV accepts YES/NO or omission (preserve on update). Model grants/revokes consent from their own account for a competitor's Tarang ID. Initial scope is one same-company edition member; models do not occupy competing participant slots, counters, entry fees or scoring. Direct creation and HR submission snapshot the model assignment; final HR consent revalidates the original model. Consent is reusable for the same competitor/event; revocation does not automatically cancel already finalized registrations. Model visibility, certificates and post-registration replacement/revocation resolution are pending.
### Shared company quota
An edition-scoped quota links 2–20 events to one combined positive entry maximum per company. It supplements per-event limits. At capacity acquisition, sum existing held company counters across all members plus all requested entries within the same transaction. No new operational counter is required; existing cancellation and expiry release semantics apply. Pending consent does not reserve shared capacity. Admin manages quotas separately from event CSV before registration opens.

### Hosted acceptance note — 2026-12-15
Season 4 draft import reported successful by the product owner using the corrected event master. Source file has 114 events; actual import result counts are unverified. Keep events as drafts until the organizer confirms all provisional settings and operational fields. UC-13 successful import path is owner-reported; negative paths and upsert/export/publication tests remain pending.

### Registration-ready publication (supersedes earlier full-configuration publication requirement)
Publication validates core event inputs but does not require operational details. Missing dates/venue display as to be announced. Edition dates bound all registrations; event dates can narrow that window. Admin individual edit allows only description, startsAt, endsAt, venue, judgingCriteria and prizes on published events during CONFIGURATION, REGISTRATION_OPEN and REGISTRATION_CLOSED. Rules, eligibility, fees, code, participant limits and other registration fields remain locked; CSV upsert remains draft-only. Execution validation is surfaced as an informational checklist; lifecycle transition and results enforcement remain pending. Review actual business rules before publication, especially where imported text is absent.

### Restricted hosted testing
Use a newly created test edition and direct link after tester grant and OTP login. Same event CSV may be imported but all edition membership, event IDs, counters, registrations and company accounts are independent. Grant access by UID before join. Registration remains subject to lifecycle, dates and event rules. Test reporting exclusion and negative-path acceptance pending.

### Five-solo-entry guard
Direct creation and HR batch submission share an edition/participant transactional lock and query existing registration documents before any writes. No counter migration; active legacy entries count. HR draft preview remains advisory and does not enforce combined quota until submission. Group and supporting model roles do not count. Existing over-limit registrations are not cancelled automatically. Expired holds release when terminal status cleanup runs.

### Participant event explorer
Event cards show fee, entry type, participant requirements, gender/model requirements and expandable rules. Search, category and type stored in URL. Joined users may confirm ordinary single-entry solo events inline using existing idempotent callable; group/model and multi-entry events retain protected registration form. Cart and My events links are surfaced throughout. Summary uses existing listMine and cart helper; only active statuses count toward solo usage, expired reservations excluded from cart by timestamp. No change to payment settlement or data schema. Auth redirects may reset filters, and first-time join still requires an explicit onboarding step.

### Festival registration language and payment window
New paid reservations are valid for 48 hours from creation (individual) or final consent (group and company batch). Existing deadlines remain unchanged; no revival of expired entries. Group and HR consent windows remain 24 hours. Registration Summary replaces shopping-cart wording in participant UI; internal routes and payment contracts unchanged. Payment gateway remains disabled.

### Editorial catalogue refinement
Presentation-only category normalization removes trailing solo/group labels from cards (not stored values or filter keys). Small original discipline line marks replace repetitive top stripes; compact metadata and secondary fees support scanning. Existing registration status is separate from View entry. Catalogue header and tabs scroll in normal document flow; registration and eligibility services remain unchanged.

Compact programme toolbar places search, type/category filters and view switch together on wide screens; controls wrap on narrow screens. Grid remains default, list view uses the same event cards and registration actions. Clear filters preserves the view parameter; event detail placeholders are consolidated.

The programme now uses a single responsive grid (one column on mobile, two on larger small screens, three on desktop); list view and layout selector are removed by product-owner decision. Compact filters and all registration behaviour remain unchanged.

### Coordinator-led group entries
New direct group UI calls createCoordinatorGroupRegistration with optional member details. Existing registration participant arrays contain only the authenticated coordinator; private roster records hold additional unverified members. This does not create accounts or grant permissions. One group fee and capacity unit claimed immediately. Roster completeness uses minimum including coordinator; maximum and technical cap enforced; employee/mobile duplicates within roster rejected. Editing currently closes at existing edition/event registration deadline and terminal/expired entries are read-only. Organizer verification, configurable later deadline, cross-group member limits, identity reconciliation, downstream results/certificates remain TBD. Existing invitation callable retained for old clients and HR consent unchanged.

Participant dashboard UC-22 aggregates existing authorized edition membership, listMine, published events and coordinator roster reads. Active status counts mirror solo quota; personal fees use existing cart helper, schedules include only confirmed entries with future announced start times. Roster completeness is not verification. Online payment remains disabled.

Admin UC-23 adds read-only edition-specific directory, filtered CSV, on-demand roster inspection and links to existing deadline settings. Group completeness is not verified eligibility; no admin payment override, member verification mutation or new deadlines in this phase.

Admin event-specific registration view reuses the authorized registration directory and filters by event ID. Configured events with no entries remain selectable; event-specific statistics and CSV use scoped records, not edition-wide totals.

Product owner decision: organizer verification of direct group member details is not a prerequisite to registration or payment; defer operational checks to event day. Existing HR account-based bulk entries retain their consent and identity validations until the revised HR identity design is implemented. UC-24 enhances bulk selection and company-specific HR workspace without changing registration invariants.

UC-24 access fix: company approval and active role remain required. A role lookup failure can be retried; a published-event catalog failure does not invalidate an approved company workspace. No changes to batch, participant consent or group verification behavior.

UC-24 directory displays participant-origin and company-origin registrations with actual status and payment status, without merging HR batch drafts into registration counts. Company association from edition membership is displayed independently of invitation/associate verification. Group entries are counted once; manual roster contacts are not included. Existing paid/unpaid, consent, eligibility and batch invariants remain unchanged.

Product owner decision: do not display or count EXPIRED event registrations or expired HR batches in operational portals, reports or export. Suppress them on read and defensively at presentation. No record deletion, quota/counter mutation, status transition or expiry timing change. Other statuses and existing deadline checks remain unchanged.

UC-25 HR manual employee roster is a prerequisite, not accountless registration. Existing verified-associate bulk builder remains unchanged; linking an account does not bypass consent, solo or group limits. A later reviewed slice must reconcile duplicate identities across participant and HR registrations, validate eligibility, define consent/payment policy and handle partial group rosters before accountless entries can be enabled.

### Gender-specific registrations and email-intent acceptance
Participants must complete the global profile after mobile OTP (legacy users keep their membership and existing Tarang ID). The trusted Functions check a restricted event against an explicit edition override if one exists, otherwise the declared global gender; an unmatched or unspecified category returns a failed-precondition message. HR may enter an optional gender in the employee form/CSV, and an unclaimed employee must have a matching declaration for a restricted event. Open-event registrations remain unaffected by gender eligibility. Existing provisional entries remain mapped on matching verified mobile claim; organizer resolves discrepancies in person. Regression acceptance: matching category succeeds, mismatching category fails, open succeeds, legacy profile is prompted, and the queue records pending versus confirmed registration distinctly without exposing notification records to clients. Real email delivery is deferred; inspect only private intent records after deploying triggers.

### Participant fee review clarification (2026-12-21)
The direct coordinator-led group callable creates a single payable or free-confirmed registration with coordinator as the only account participant and no pending participant IDs; private member details can be empty or partial. Checkout preparation uses registration state, ownership, authoritative fee, expiry and pending participant IDs, not group roster completeness/verification. Existing legacy invitation-based records and HR consent flows retain their separate requirements. The Registration Fees UI lists eligible self-paid pending entries and offers withdrawal confirmation; it cannot create, settle or mark payment. The five-solo limit, 48-hour hold and existing cancellation/expiry transactions are unchanged.

### Homepage anonymous programme
The homepage reuses public edition discovery and the existing edition-scoped published-event reader. The original showcase excluded private/test editions even for a signed-in tester (superseded by the test programme preview below) and defensively removes draft or cross-edition records from rendering. The selected public edition is the only event query scope. Filters and progressive display operate on its read-only catalogue. Existing event-detail and protected registration routes are unchanged.

### Read-only test programme preview
For internal acceptance, the homepage additionally queries registration-open test editions and reads only their published events; direct list/detail use matching rules. Test banners distinguish preview data from official registration. isPublic and isFeatured stay false on test editions; existing grants are still mandatory for joining, registering and privileged access. Closing test registration removes the guest catalogue exception.

The public directory replaces the separate homepage event showcase. /events reuses the existing list/card/filter component and /events/:editionId/:eventId reuses detail presentation in browse-only mode. Existing edition-specific list/detail and protected registration URLs remain intact. No registration actions for guests; membership read must succeed before member-specific actions appear.

### Auth-aware shared event catalogue
The shared /events directory and public detail route now use the same participant registration actions as the edition explorer once the signed-in caller's edition membership and (for test editions) active grant are verified. A granted account without membership must join first. Missing or failed grant checks and anonymous sessions remain read-only. Existing protected registration forms receive the originating explorer and filter state; they return to the selected edition's catalogue without losing the filters. All mutations continue using the same trusted callables and their transactional authorization and quotas.

Payment Stage 2 adds configured private-test participant checkout via Cofee only; all public/live and HR checkout remains disabled. Linked fee orders stay visible for status/recovery but cannot be added to a new order. See [Cofee foundation](cofee-payment-foundation.md) for remaining cancellation, webhook and reconciliation activation gates.
