# Event Registration MVP

## Delivery slices

The event-registration MVP is intentionally split so each security boundary can be reviewed and deployed independently.

1. **Module A — event configuration and catalog:** edition-scoped event drafts, trusted admin mutations, publication validation and public published-event reads.
2. **Module B — participant entries:** membership-backed individual/group entries, server-enforced eligibility, limits and checkout preparation.
3. **Module C — Company Portal:** verified company access, authenticated associates, invitations, bulk entries and consolidated checkout preparation.
4. **Module D — payments:** provider-independent orders, signed webhook verification, idempotent settlement, receipts and reconciliation. The gateway and merchant configuration remain TBD.
5. **Module E — operations:** event-wise verification, volunteer workflows and chest-number allocation. Judge views continue to use anonymous identifiers where applicable.

No module trusts client-calculated fees, client-declared payment success or direct writes to protected operational collections.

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
- Publication is permitted only while the parent edition is `CONFIGURATION`.
- Published event configuration is immutable in this MVP. A controlled correction/versioning workflow is TBD.
- Event codes are immutable and unique within an edition.
- Direct client creates, updates and deletes are denied, including for admin clients.

Public clients may read only `PUBLISHED` events whose parent edition is public. Public list queries must constrain `status == "PUBLISHED"`; drafts and events under private editions remain indistinguishable from unavailable data.

## Registration boundary

Module A does not create event registrations. The public detail view shows registration availability only when the parent edition is public and `REGISTRATION_OPEN`, the event is published, and the event registration window contains the current time. It explicitly states that participant event entry follows in Module B.

Module B must re-read the event, membership and all limits inside trusted backend operations. It must never trust fee, eligibility, member lists, capacity or success state sent by the browser.

## Unresolved decisions

- Payment provider, merchant account, webhook secrets, refund policy and receipt numbering are TBD.
- Formal structured eligibility dimensions beyond the organizer-authored statement are TBD. Module B must not infer unapproved age/gender/employee rules.
- Published-event correction/versioning and cancellation policy are TBD.
- Submission artifact requirements, storage quotas and deadlines beyond the event window are TBD.
- Capacity waitlists, cross-event participation conflicts and per-category aggregate limits are TBD.
- Company Account verification, invitation expiry and consolidated-payment rules are deferred to Module C review.
