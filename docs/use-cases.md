# Use cases and acceptance coverage

This index tracks implemented and planned workflows. Detailed contracts and security rules remain in [architecture](architecture.md), [security](security.md), [registration MVP](event-registration-mvp.md), [Season 4 configuration](season-4-configuration.md) and [bulk import](company-bulk-import.md). Acceptance criteria below are requirements to verify, not a claim that tests have passed. Status is tracked in [development plan](development-plan.md).

## UC-01 — Mobile sign-in and global profile
Actor: participant or administrator. Preconditions: Phone provider, permitted SMS region, billing as required, authorized domain and matching Firebase project.
Flow: request OTP, verify, create or complete own global profile, restore session on refresh. Existing users retain UID across editions.
Alternates: invalid/expired OTP, failed reCAPTCHA, throttling, suspended account, incomplete profile. Show recoverable errors; do not grant access prematurely.
Acceptance: successful hosted OTP, retry after failure, logout, direct protected route, owner-only profile write; another UID cannot read/write private profile. Admin claim is server-issued, not a profile field.

## UC-02 — Create and configure an edition
Actor: admin. Preconditions: authenticated admin claim.
Flow: create unique stable code and generated document ID; save branding, dates, visibility and feature flags; progress DRAFT → CONFIGURATION → REGISTRATION_OPEN → REGISTRATION_CLOSED → LIVE → RESULT_FINALIZATION → COMPLETED → ARCHIVED through explicit transitions.
Alternates: duplicate code, invalid dates, unauthorized writes, invalid lifecycle transitions.
Acceptance: private edition absent from public discovery; featured selection respects visibility; dates do not automatically open registration; reverse transitions rejected.

## UC-03 — Configure participant IDs
Actor: admin. Preconditions: edition DRAFT or CONFIGURATION, no allocator or memberships.
Flow: open edition settings, load existing policy, enter uppercase alphanumeric prefix (2–24 characters), 1–12 digits and valid starting sequence; preview first ID and save independently of the edition form.
Alternates: invalid format, malformed existing policy, authorization failure, allocation or registration opening during editing.
Acceptance: existing policy loads unchanged; valid policy persists; non-admin callable denied; no client writes; save fails once allocator or membership exists or lifecycle advances; concurrent first allocation cannot race past the lock; preview is not an allocator counter. See [Season 4 configuration](season-4-configuration.md).

## UC-04 — Manage global Company Master
Actor: admin. Flow: create, rename or deactivate canonical company; normalize names; preserve unique reservation across concurrent writers.
Alternates: duplicate name, ambiguous legacy ownership, invalid website, inactive company.
Acceptance: duplicate normalized names cannot be created; existing inactive records retain name ownership; participants see only eligible active companies; existing memberships remain edition-scoped.

## UC-05 — Bulk import companies
Actor: admin. Preconditions: reviewed CSV with name,shortName,website; deployed bulk callables.
Flow: upload UTF-8 CSV (up to 5,000 rows / 2 MB), preview, review aliases and eligibility, confirm new rows, view per-row results. New companies are ACTIVE.
Alternates: malformed CSV, duplicates, existing name, ambiguous legacy state, interrupted request, concurrent writer.
Acceptance: preview performs no writes; exact normalized duplicates skipped; existing records not overwritten/reactivated; retry preserves existing names; authorization denied to non-admin; rows commit independently and partial results are visible. XLSX and fuzzy alias matching deferred; research metadata stays outside canonical schema. See [bulk import](company-bulk-import.md).

## UC-06 — Join edition and obtain Tarang ID
Actor: authenticated, eligible, profile-complete participant. Preconditions: public REGISTRATION_OPEN edition, valid identity policy and active company.
Flow: select existing company, confirm, invoke joinEdition; atomically allocate ID and membership; re-read own membership.
Alternates: closed edition, missing policy, exhausted sequence, inactive company, existing membership or pending Other Company request.
Acceptance: one membership per UID/edition; same-company retry returns existing ID; different-company retry rejected; concurrent allocation unique; allocator and membership writes denied to clients.

## UC-07 — Request unlisted company and resolve
Actors: participant and admin. Flow: participant submits Other Company request; admin maps to existing company, creates canonical company or rejects; approval allocates membership atomically. Participant can withdraw pending request.
Alternates: duplicate request, race with direct join, inactive company, expired registration, repeated resolution.
Acceptance: one active request; decision audit preserved; repeat resolution does not allocate twice; only admin can resolve.

## UC-08 — Configure and publish events
Actor: admin. Flow: create edition-scoped draft, define category/type/mode, fee, rules, capacity and judging/points, publish while CONFIGURATION.
Alternates: duplicate event code, invalid configuration, published event edit.
Acceptance: public reads limited to published events under public editions; trusted mutation only; published configuration immutable under current MVP.

## UC-09 — Individual and group entry
Actor: eligible edition member. Flow: select published event, submit individual entry or same-company group, obtain member consent where required; free entry confirmed, paid entry reserved pending payment.
Alternates: ineligible membership, closed window, duplicate, capacity exceeded, consent declined/expired, cancellation.
Acceptance: shared counters and server fees authoritative; group fee per entry; cancellation/expiry releases capacity once; five-solo-event edition-wide restriction must be verified across participant and HR paths before release (branch inclusion unresolved); group entries subject to event rules.

## UC-10 — HR portal and bulk registration
Actors: approved company account administrator and eligible associates. Flow: account approval, role assignment, invitation acceptance, associate verification, draft batch, submit up to 10 entries/100 participant slots, collect individual consent, confirm free batch or prepare company-paid hold.
Alternates: revoked role, mismatched membership/company, invalid batch, rejected consent, expiry.
Acceptance: no HR impersonation of participant consent; atomic submission; shared capacity controls; company payer separate from participant cart.

## UC-11 — Personal cart and checkout review
Actor: participant payer. Flow: view payable personal holds, cancel an eligible entry, review up to 50 distinct registration IDs via server quote.
Alternates: expired, cancelled, company-funded, already ordered, unauthorized or consent-pending entry.
Acceptance: authoritative INR total and earliest expiry; duplicate selections rejected; no payment order created and no settlement; gateway action remains disabled.

## UC-12 — Payment order lifecycle (pending)
Actors: participant payer, HR payer, trusted gateway. Preconditions: provider and settlement design approved.
Target: consolidate eligible entries, atomically associate orders, prevent overlapping orders, verify signed settlement, reconcile expiry/cancellation/refunds/receipts. No client-declared payment success. Acceptance details require separate design and implementation review.

## Later use cases (pending detailed review)
Volunteer verification and chest allocation; judge assignment and anonymity; result entry and correction; scoring/leaderboards; certificate generation; submissions; WhatsApp; optional QR. Define actors, permissions, data ownership, alternate flows and acceptance tests before implementation. Do not infer unapproved rules.

## UC-13 — Bulk event import and publication
Actor: admin. Preconditions: target edition DRAFT or CONFIGURATION for import; CONFIGURATION for publication. Flow: download UTF-8 CSV, populate explicit event configuration, preview, resolve duplicates and confirm draft creation; filter by category and select reviewed drafts for publication. Alternate paths: invalid CSV, duplicate edition-local code, lifecycle change, missing publication fields, interrupted batch. Acceptance: preview is read-only, duplicate codes never overwrite, each write uses existing trusted transaction, no cross-edition changes, only registration-ready drafts publish (see UC-18), partial results visible and retry safe. Bulk fee updates and copying previous editions remain separate pending slices.

### UC-13 extension — controlled draft override and export
Admin exports the edition CSV, edits it, selects CREATE/UPDATE/UPSERT, previews field changes and confirms. Match by stable edition-local code; retain document ID; blank optional fields preserve existing values. Published events cannot change; missing rows never delete events. Stale preview versions reject updates, and each successful update records a backend-only audit. Acceptance: export/import round trip, all three modes, no cross-edition writes, stale version rejection, no-op retry, audit atomicity and published protection. Clearing optional values requires individual draft editing.

## UC-14 — Group size without a competition maximum
Admin sets a group event maximum to blank in its draft form or UNLIMITED in CSV. Stored maxParticipants is null; individual events still require exactly one. Participant creation and HR draft/submission must enforce minimum and finite maximum when present. Existing technical limits remain (direct groups up to 50 total and HR batches up to 100 participant slots); larger groups require a separately reviewed staged workflow. Acceptance: null round trip, finite limits unchanged, individual null rejected, minimum enforced, technical caps enforced, no change to fees or counters.

## UC-15 — Gender-category event eligibility
Admin configures OPEN/MEN/WOMEN on draft event; missing legacy rule means OPEN. Organizer records participant-agreed competition category by UID for the edition using admin-only callable. Restricted entries require matching category for every competing participant; missing, unspecified or mismatched category blocks entry. Participant creation, group acceptance, HR preview/submission and final consent enforce the rule. No category inference or HR access to private records. Acceptance: legacy/open entry unaffected, restricted mismatches fail closed, direct client writes denied, cross-edition records do not qualify, audit created atomically, decline and expiry remain available. Category verification procedure, participant-facing request/correction UX and retention policy require organizer approval before rollout.

## UC-17 — Supporting model for individual event
Admin sets modelRequired for an individual event; CSV YES/NO, blank preserves draft setting. A model signs in using their own account and grants consent for an exact competitor Tarang ID and event. Initial proposed policy: one model, both active edition members of same company, no self-model. Competitor or HR registers normally after consent; assignment snapshot is stored separately, not in competing participant IDs. HR final consent rechecks the same model. Revocation blocks future registration and pending HR finalization; existing finalized entries require organizer resolution. Acceptance: missing/revoked consent rejected, cross-company/self consent rejected, no model competition counters, assignment atomic, old events unchanged. Model certificate policy and participant/organizer read/management views remain TBD; verify policy before rollout.
## UC-16 — Shared company quotas
Admin selects 2–20 existing events in an edition and a positive combined maximum before registration opens. Each event belongs to at most one quota. Participant individual creation, final group consent and final HR batch consent sum existing held company counters and proposed additions transactionally. Pending consent does not hold company capacity; cancellation/expiry reuse existing counter release. Verify concurrent cross-event submissions, batch totals, separate companies/editions, overlapping quota rejection and lifecycle lock. Quotas are configured separately from CSV.

## UC-18 — Registration-ready publication
Admin reviews registration configuration and publishes a draft during edition CONFIGURATION. Missing operational dates, venue, description, text rules, eligibility notes, judging criteria and prize definitions do not block publication. Structured registration constraints remain validated; organizers must review them before opening registration. Bulk selection displays client-side readiness; backend rechecks each event. Published registration settings remain locked; description, schedule, venue, judging and prizes may be updated individually until LIVE. Edition and event registration windows both apply; absent event dates inherit edition bounds. Execution readiness is informational only until later lifecycle enforcement is implemented. Acceptance: publish incomplete operational fields, read published events, reject invalid fees/limits (including invalid stored drafts), reject draft publication/edits outside the permitted lifecycle, allow published operational updates before LIVE without changing protected registration fields, reject edits after LIVE, enforce edition window in participant/HR paths.

## UC-19 — Controlled test edition
Admin creates a new test edition (immutable isTest flag), grants/revokes access by verified Firebase UID, configures independent ID policy and imports events as drafts. Testers sign in and use direct edition link. Test editions are never public/featured; public discovery excludes them. Participant and HR registration authorization checks require active grants alongside existing role/membership/lifecycle constraints. Acceptance: anonymous and unauthorized direct reads denied, approved testers permitted, revocation blocks subsequent requests, normal public editions unchanged, cross-edition grants rejected, test data stays isolated. Full rules and callable coverage, frontend route compatibility and report exclusion must be verified before use.

### UC-09 / HR batch regression — BUG-001
Maximum five active individual registrations per participant per edition, across direct and HR origins. Pending consent, pending payment and confirmed entries count; terminal cancelled/declined/expired and group entries do not. Existing over-limit entries preserved. Concurrent acquisitions must serialize; HR batch additions aggregated per participant. Verify fifth succeeds, sixth rejected, cancellation/expiry frees slot, concurrent direct/HR submissions cannot exceed five, independent editions/users and idempotent retries. Expiry frees slot after status cleanup.

## UC-20 — Explore and register with fewer steps
Actor: visitor or authenticated edition participant. Explore published events by search/category/type, inspect rules and fees inline; joined participants confirm ordinary single-entry solo registration in place. Other entries use existing protected form. Successful reservations update local summary, confirmed free entries and consent states stay distinct. Navigate to cart/my events or continue exploring; no payment settlement. Authorization, fees, capacity and eligibility remain server-owned. Acceptance: search/filter combinations, return to filters, no duplicate submission while busy, five-solo display, group/model flow, anonymous/login/join flows, restricted editions, mobile and keyboard layout, error/retry, cart consistency. Counts are advisory and may be stale until reload; backend authoritative.

### UC-09 / UC-20 — Registration experience refinement
New paid individual entries, fully accepted groups and consent-complete HR batches receive a server-owned 48-hour payment reservation. Existing deadlines are preserved; consent deadlines remain unchanged. Participant UI uses Explore Events, My Registrations and Registration Summary with Register, Confirm Registration and Withdraw Registration actions. Acceptance: deadline is 48 hours, expiry and cancellation release capacity once, fee and payment state remain accurate, consolidated review works, responsive cards and keyboard navigation remain usable.

### UC-20 — Editorial catalogue presentation
Participant browses compact programme cards with category motif, event title, one participation label, eligibility/model requirements, schedule and secondary fee. Expand guidelines without stretching neighbouring cards; registration and status actions retain the existing flow. Raw category filtering and backend requirements unchanged. Header scrolls away on catalogue route, with no stacked sticky navigation. Acceptance: desktop/tablet/mobile layout, no overlap or clipped long titles, single type label, accurate status and fee, keyboard-accessible details/buttons, inline registration and existing group/model flows. No new authorization or business policy.

### UC-20 — Compact programme controls
Participants switch Grid/List layouts, combine search/category/type, and clear active filters without losing their selected layout. URL retains view and filter state. Missing event information is summarized without hiding available rules or eligibility. Verify desktop single-row toolbar, mobile wrapping, keyboard controls, long categories/titles, empty results, registration actions and return navigation. No domain or authorization changes.

### UC-20 — Grid-only programme (supersedes layout switching)
Participants browse one responsive grid; no Grid/List controls. Existing search, category/type filters, clear filters and registration actions remain. Old view parameters are ignored and removed on filter changes. Acceptance: grid only at all widths, legacy list URL still displays grid, filters and registration work unchanged.

## UC-21 — Coordinator-led group entry (supersedes mandatory invitations for new direct UI entries)
Actor: authenticated edition member. Confirm group registration with zero or more additional members, each name/employee number/mobile; coordinator included. Trusted callable claims coordinator, event, company and shared quota counters, fee per group, 48-hour paid reservation or free confirmation. No additional accounts or consent responses required; coordinator attests same-company membership and permission to share. Manage roster from registration details while registration window open, with optimistic revision protection. Roster size completeness is separate from verified eligibility. Existing legacy and HR flows unchanged. Acceptance: empty/partial roster, late additions/edit/remove, maximum and duplicate enforcement, no additional solo slot, one fee, capacity/concurrency, owner-only reads/writes, revoked test access, expiry/cancellation, legacy compatibility. Final minimum/gender/company verification before participation is not implemented; organizer approval needed before live execution.

## UC-22 — Participant dashboard
Authenticated participant selects a public edition or opens a permitted test edition from its explorer shortcut. Show own membership, active solo/group totals, confirmed entries, personal pending fees and earliest deadline, incomplete coordinator rosters and pending legacy/HR invitations, upcoming confirmed published events. Existing detail, registration summary and explorer routes perform actions. No payment creation, new permissions or PII display from rosters. Refresh after changes. Acceptance: edition/user isolation, no membership, empty state, failed schedule/roster reads, current deadlines, company-paid exclusions, authorized test links, responsive layout. Default selects first registration-open public edition, then featured/first; test discovery remains private.

### UC-22 — Authorized test edition discovery
Authenticated active participants see public editions plus private test editions with their own active matching tester grants. Revoked or missing grants exclude the edition; public discovery unchanged. Refresh rechecks grants. Acceptance: authorized tester sees test edition without a direct link, non-tester and revoked tester cannot discover it, unauthenticated caller rejected, public editions remain usable if private discovery fails.

### UC-22 — Consistent tester entry points
Authorized signed-in testers see a distinct Your test editions section on Home and Editions, with links to event explorer and edition dashboard. Guests and users without active grants see no section. Sign-out/account switch discards private UI state; reload/navigation rechecks grants. Featured public edition remains independent. Acceptance: authorized/non-authorized/revoked sessions, public discovery failure behavior, account switching and links.

## UC-23 — Admin registration directory
Actor: active verified administrator with admin claim. Open an explicit edition (test labeled) and its Registrations section, load all registration pages, review edition totals and filter by registered account name/Tarang ID, event, company, entry type, registration/payment status. Export filtered registration records as CSV (no additional member phone/employee details). View private group roster on demand with completeness distinguished from verification. No payment, roster or registration mutation. Existing edition/event settings links manage existing deadlines. Fail closed on unauthorized reads; failed list requests do not display partial totals. Acceptance: admin vs non-admin, edition isolation, paging, terminal records, empty/error states, legacy/HR and coordinator groups, formula-safe export. Additional member search, persistent organizer verification, roster deadline configuration and XLSX are TBD.

### UC-23 — Event-specific registration view
Admin opens Registrations from an event row or event edit page, or selects an event in the registration directory. URL contains edition and event IDs. Event selector uses configured events including zero-entry events. Metrics, rows, company options and CSV are restricted to the selected event; clearing secondary filters preserves scope. Opening another edition starts with all events. Selecting All events returns to edition totals. Verify direct links, zero entries, same-name distinct IDs, invalid event selection, exports and edition isolation.

## UC-24 — HR workspace and bulk selection
Actor: authenticated representative of an approved edition/company account. Open Company Portal from navigation; select enabled public or authorized test edition. Overview reports loaded company-linked employees and HR batches only. Employees tab searches linked employees and manages existing invitations/association status. Bulk Registration selects verified employees and event: solo creates one item per employee; group creates one item with required participant count and one group fee. Reject duplicate event/employee pairs, honor existing 10-entry/100-slot submission bounds, validate via trusted backend, save draft, edit or submit for existing consent workflow. Registrations and Payments display scoped batch details, deadlines and unexpired ready fees; checkout never settles payment. Company switching clears unsaved drafts after confirmation; refreshed authorization failure hides workspace data. Acceptance: company/session isolation, enabled test editions, solo/group counts, nullable group maximum, duplicate and size bounds, consent, expiry, fee totals and revocation. Manual employee identity capture, accountless entries, partial HR group registration and sponsored independent entries require a separately tested identity/quota design; no bypass introduced.

UC-24 regression acceptance: pending requester cannot open HR workspace; approved requester with active explicit role opens it without another request or re-login; unrelated users see no company data; revoked users fail closed; an event catalog failure does not hide an authorized workspace; failed portal lookup can be retried. Test on hosted Firebase after role index reaches Ready.

UC-24 directory extension: authorized company representative opens Employees to see edition members with the selected canonical company ID (including requester and independent participants); search by name/Tarang ID. Registrations lists actual company-attributed event entries, independent or HR-origin, with event filter, entry/payment status and fee; drafts remain separately labeled. Directory reads use paginated trusted callables and no new writes. A directory failure is explicit and retriable by Refresh. Acceptance: existing independently registered owner/colleague visible, other company/edition denied, pending/revoked role denied, pagination, group counted once, accurate statuses and no automatic HR verification or payment reassignment. Manual roster contacts remain excluded.

Registration visibility regression: participants, company representatives and admins must not see or count entries whose registration status is EXPIRED, including event-specific lists, exports and expired HR batches. Old direct participant detail links resolve to unavailable. A cancelled entry is not an expired registration even when its payment status is EXPIRED. Existing pending/confirmed/cancelled/declined behavior remains unchanged; expired history must not displace visible rows at a list read limit. Acceptance: mixed and expired-only lists, empty paginated pages with next cursor, counts, CSV, stale caller results, direct link, retention and unchanged quota release.

## UC-25 — Company HR employee roster
Actor: approved company admin or HR representative; active global user/company, edition/test access and role. Goal: create private employee records without requiring an account. Add name, employee number and Indian mobile manually, or review CSV (name,employeeNumber,mobile; 1–100 rows); trusted transaction normalizes identifiers, rejects duplicate ID/mobile and conflicts atomically, allows identical retry. List/search paged records. Explicitly link to an existing selected same-company edition member only when verified mobile matches; store one-to-one UID/Tarang ID link. No HR verification, event entry, quota claim, account creation or consent mutation. Alternate paths: malformed file, conflicts, stale/revoked authority, missing/mismatched/mobile or already linked account, retry. Acceptance: duplicate race, atomic rollback, isolation, denied direct access, link mismatch, no synthetic user or registration. Pending: correction/removal, native XLSX, cross-edition roster reuse, participant self-claim and accountless event quota/consent reconciliation.

## HR registers an employee before account creation

1. An approved HR/Company Admin imports or adds employee name, employee number and mobile in Employees.
2. Under Bulk Registration, select a roster event and employee(s). Individual selections become individual entries; group selections must meet the complete group size. Review the consolidated amount and attest to authorization.
3. A free batch confirms; paid batch is ready for company checkout with the usual 48-hour deadline. Participant is not responsible for the company fee.
4. Employee logs in with the same mobile using OTP, completes their global profile if new, and their reserved Tarang ID, edition membership, active registrations and roster link are mapped automatically. No extra registration or duplicate fee is required.
5. Admin and company views show active entries. Expired entries are not displayed or counted. Wrong phone, another company, pending company request, or missing private test access must not silently link. Resolve conflicts and refresh participant dashboard. Gender-restricted events require verified eligibility; model-required events use existing consent workflow. No fake consent is recorded.

## UC — Consistent action feedback (UI stabilization)

Actor: any user completing an action in the public, participant, HR or admin experience. Preconditions: application shell is rendered; existing business authorization still applies. On a completed action, display appropriate success/info/warning/error toast without scrolling or moving content. On transient service failure, display error toast; field validation stays adjacent to inputs, and access/load failures, pending approvals, reservation deadlines and partial-operation recovery remain visible. Toasts auto-dismiss by tone, can be closed, pause on hover/focus, deduplicate and clear on identity change. No sensitive state or server writes added. Acceptance: success/error on representative HR and participant actions, no duplicate under StrictMode, status/alert accessibility, dismissal/expiry/focus, navigation persistence within identity, mobile 375px/desktop 768/1024/1440 visual check, inline persistent guidance preserved.

### Profile completion and notification intents
New participants supply a valid email and gender declaration after mobile OTP. Existing participants missing either field are prompted once, retaining their UID, edition memberships and Tarang IDs. Open events remain eligible for all gender declarations; restricted events require the matching declaration or admin override. HR may supply an employee gender in roster import for restricted entries; unknown gender is permitted for open events. Signup completion, edition join, pending-payment registration and confirmed registration each queue a separate future email intent; HR provisional participants receive registration intents only after mapping to a real account via mobile claim. No expiry notifications are queued. Existing complete profiles and prior entries are not bulk backfilled.

### UC-20 / UC-22 — mobile participant workspace presentation
Actor: authenticated edition participant. Existing edition selection and membership rules remain unchanged. Main flow: open dashboard, choose edition, read Tarang ID and active registration breakdown, open an exact entry or explore events, review member actions/upcoming confirmed schedule, then review fees at the bottom. The same edition-scoped route navigation connects dashboard, event explorer, entry list and fee summary. Empty/loading/error states remain explicit; inaccessible editions do not expose private data. Existing client service and backend ownership, payment availability, expiry visibility and eligibility remain unchanged. Acceptance: registrations precede schedule and fees in DOM/visual order; valid counts and pending amounts are unchanged; expired entries remain hidden; group/HR entries retain correct state; public event filtering and coordinator-led entry work; reachable mobile controls, readable long labels and no decorative arrows in action text. Responsive acceptance at 375/768/1024/1440 px remains to be performed.

### Admin mobile navigation

An authorized admin can enter an edition and switch among its settings, events, registrations, requests and accounts without returning to the edition list. Event-specific registrations retain the edition and event query parameters. Search and optional filters narrow directory results; registration details open immediately after the selected record. Expired registrations remain excluded from results and counts.

### Cross-viewport workspace acceptance

Existing public, participant, company/HR and admin actors retain the same authentication, scope and permissions. On desktop, use available workspace width and an admin navigation rail, with readable tables on sufficiently wide content and card rows at narrow widths. Participant entries precede fees in reading order; HR entries, approval and checkout actions remain unchanged. On narrow devices, all actions and field validation remain reachable and content reflows without clipped controls. Error/empty/denied states continue to use existing services and guards. Verify at 375, 768, 1024, 1280 and 1440px with long names, active registration details, filters, import, role switching and checkout review (real payment disabled). No change to data ownership or business policy.

### Edition-scoped registration directory

Actor: authorized admin. Open Editions, choose Open edition, then Registrations or an event's Registrations action. Edition is determined by the route, not a second selector; optional `event` narrows entries. Legacy URLs with edition and event parameters redirect to the same scope; a missing edition redirects to Editions and an unknown edition shows unavailable state. Search, filters, detail, export and expired-entry exclusion retain existing behavior. Global Companies remains Company Master; all reads and authorization stay with existing services and rules. Acceptance: three global links, edition active on scoped views, event scope retained on deep links, no unscoped records displayed, compact mobile layout and usable desktop navigation.

### Admin screenshot regression (UC-02/03/04/08/19/23)
Admin opens edition settings, expands relevant sections, edits fields, sees dirty state and saves; validation errors reveal the containing section. Locked ID policy is read-only. Test edition access accepts exact E.164 mobile (10-digit India shorthand normalized to +91) or UID; admin confirms target and grant/revoke; unmatched/ambiguous verified profiles fail without changing grants. Company Master search/status and pagination stay global. Events search/category/status and registration links remain scoped. Admin company account rows show requester display name where available and require confirmation to revoke. Registrations with either status or payment status EXPIRED are omitted from results, totals, exports and roster detail, without deleting records. Non-expired cancelled records remain available. Acceptance: test both new and locked settings and empty/loading/error states, mobile date sizing at 375px and 768px, desktop at 1024px and 1440px, verify existing permission restrictions and old UID requests.
