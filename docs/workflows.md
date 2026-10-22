# Workflow boundaries

## Participant

Phase 1A implements only global identity:

1. Enter an Indian mobile number, normalized to E.164 with `+91`.
2. Pass Firebase web reCAPTCHA and request an OTP.
3. Verify the OTP; Firebase Auth becomes the authority for phone ownership and restores future sessions.
4. Resolve `users/{uid}` or create the minimal global record from verified Firebase phone data.
5. Complete required full name and optional email when `profileCompleted` is false.
6. Enter the authenticated participant workspace placeholder, or see a neutral unavailable screen when status is suspended/deactivated.
7. Sign out through Firebase Auth.

Phase 1C.1 defines edition membership, company-request and participant-identity contracts plus their read-only/client-denied security boundary. Phase 1C.2A adds backend-only existing-company joining. Phase 1C.3A adds public edition discovery and registration entry without invoking that join operation.

Public visitors may browse only editions with `isPublic == true`, review branding and dates, and see registration availability derived from the explicit edition lifecycle. Only `REGISTRATION_OPEN` presents a registration action. Selecting it routes through the existing OTP and profile-completion workflow when needed, using a validated local return target so the participant returns to the same edition without enabling an open redirect.

After authentication, registration entry reads the caller's exact edition membership. An existing membership displays the participant, edition, server-issued Tarang ID and historical company-name snapshot. When membership is absent and registration is open, Phase 1C.3B lists rule-filtered active companies. The participant confirms one company and the client calls `joinEdition` with only `editionId` and `companyId`; it then refreshes the authoritative membership before showing success. Duplicate clicks are disabled while a call is in flight, and backend idempotency remains authoritative for network retries. Suspended/deactivated accounts continue to use the existing unavailable-account route.

If no active company matches, the participant can submit a validated Other Company name through `submitCompanyRequest`. A server-created pending request replaces the selection form only after an authoritative owner query. Pending presentation explicitly states that no membership or Tarang ID exists. Withdrawal requires confirmation, calls `withdrawCompanyRequest`, preserves terminal history and refreshes pending state. Resolution races trigger membership/state refresh rather than fabricating success. Edition closure or eligibility changes are ultimately enforced by the callable transaction and are presented as a failed registration action.

For a direct existing-company join, a signed-in client will eventually call `joinEdition` with only `editionId` and `companyId`. The callable derives UID from Firebase callable authentication, then checks the global user, existing membership, public `REGISTRATION_OPEN` edition, active Company Master record and participant-identity policy. It takes the company snapshot from Company Master and creates the allocator update plus membership atomically.

A valid same-company retry still requires the current authenticated global user to be `ACTIVE` and profile-complete. It then returns the historical membership and leaves the allocator unchanged without reapplying current edition, company or identity-policy eligibility, including when registration later closes. A retry naming a different company is rejected; there is no participant company-change workflow. A first-time join fails closed for invalid configuration or sequence exhaustion.

Future HR-created provisional people require a trusted backend claim/merge workflow. No current client workflow creates provisional global users.

## Company

An HR user is associated with Company Master and requires edition-relevant admin verification. Company Account approval, secure invitation, associate verification, reviewed batch editing/submission, participant consent and consolidated checkout preparation are implemented. Payment order creation and settlement remain incomplete.

The Module C foundation supports participant-led Company Account onboarding, admin approval/rejection/revocation and explicit `COMPANY_ADMIN`/`HR` role assignments. Approved representatives create private single-use invitations. Recipients authenticate with their own accounts and must hold a matching edition membership. Associate acceptance remains pending until an authorized representative verifies it; revocation and inactive Company Master state fail closed.

Verified representatives assemble individual/group batch items from verified associates, preview each item against authoritative published event/membership state, and save or edit an idempotent server-priced draft. Partial validation errors cause no write. Drafts are review artifacts only: they create no registration, claim no capacity and cannot enter payment settlement.

Submitting a reviewed draft atomically creates every company-origin registration and owner-specific consent request. Participant event limits are held during the 24-hour consent period, while event/company capacity is claimed only when the final required participant accepts. Every associate sees the entry in My Events and accepts or declines only as their own authenticated UID. Decline cancels the entire batch; expiry releases holds once. Final consent revalidates the whole batch and either confirms all free entries or creates one 15-minute company-paid checkout-ready hold. One fee applies per entry, including one fee for a group regardless of group size. Checkout preparation returns an authoritative itemized total but creates no order and cannot mark payment successful.

Admins list/search, create, edit and activate/deactivate global Company Master records. Deactivation replaces deletion. Phase 1C.2B.2 keeps those screens but routes mutations through trusted admin-claim callables, where normalized-name reservations enforce uniqueness transactionally. Inactive companies continue to reserve their name; rename releases the previous name atomically.

When an eligible participant cannot find an active company, Phase 1C.2B.1 allows a trusted `submitCompanyRequest` call with only `editionId` and `requestedName`. The request starts `PENDING`; the backend supplies UID, normalized name, status and timestamps. An identical retry returns the active request, while a different name is rejected until the active request becomes terminal. The participant may call `withdrawCompanyRequest` for their own pending request, producing `PENDING -> WITHDRAWN` and preserving its history.

Request creation/withdrawal and reservation creation/release are atomic. A deterministic reservation serializes supported writers, and a bounded pending-only query detects missing, orphaned or duplicate pending state without making request cost grow with terminal history. Inconsistent state fails closed rather than being repaired. Withdrawal remains available after registration closes because it changes only the participant's pending history; submission and same-request submission retries require the edition to remain public and `REGISTRATION_OPEN`.

While the request is pending, no membership is created and no Tarang ID is issued. `joinEdition` rejects active or orphaned pending Other Company state, and submission rejects an existing membership, including under concurrent calls. An authorized admin may call `resolveCompanyRequest` with `APPROVE_EXISTING`, `APPROVE_NEW` or `REJECT`. Approval requires the participant and edition still to be join-eligible and creates Company Master state when needed, membership, allocator update, request resolution and reservation release atomically. Rejection remains available after registration closes and never allocates an ID. Participants and admin clients never write Company Master, company requests, reservations or memberships directly.

Repeated identical resolutions return validated terminal history without changing its resolver or consuming another sequence. A conflicting decision or company mapping fails. Approval, withdrawal, rejection and direct joining coordinate on the request, reservation, membership and allocator documents, so concurrent operations cannot partially resolve a request or issue duplicate IDs.

Existing-company join eligibility requires an authenticated, active, profile-complete global user; a public edition in `REGISTRATION_OPEN`; no existing membership; an active selected company; and a valid participant-identity policy. Phase 1C.2A implements this trusted backend operation, and Phase 1C.3B supplies its reviewed participant client plus Other Company request/withdrawal integration. Admin resolution remains a separate admin-surface milestone.

Tarang ID follows the edition-configured `{prefix}-{zeroPaddedSequence}` concept. Prefix is never inferred from year/name/code. Phase 1C.2A allocation is transactional and backend-only; IDs are immutable and never reused, gaps are acceptable, and configured-width exhaustion stops joining.

## Participant event entry

An edition member opens a published event while the public edition is `REGISTRATION_OPEN` and the event window is active. Individual entries are created transactionally with participant, company and capacity counters. Free entries confirm immediately; paid entries receive a 15-minute `PENDING_PAYMENT` hold and remain unconfirmed.

For a group event, the initiator supplies exact Tarang IDs. The backend verifies ACTIVE same-company edition members and creates a 24-hour `PENDING_MEMBER_CONFIRMATION` entry without claiming event capacity. Invitees authenticate and accept or decline. Final acceptance revalidates every member and atomically claims counters. Decline, pending cancellation and expiry preserve history while releasing holds. Confirmed cancellation/refund behavior is TBD.

## Volunteer

Within assigned edition/event scope, verify participants and allocate chest numbers. Assignment, override and uniqueness rules are TBD.

## Judge / coordinator

Judging normally occurs on paper using chest/anonymous identifiers. An authorized judge or coordinator later enters final results. Result/scoring logic is deferred.

## Admin

Phase 1B admins manage editions and Company Master. An edition is created in `DRAFT` and moves only through explicit actions:

```text
DRAFT -> CONFIGURATION -> REGISTRATION_OPEN -> REGISTRATION_CLOSED -> LIVE
      -> RESULT_FINALIZATION -> COMPLETED -> ARCHIVED
```

Configured dates never trigger status automatically. Ordinary UI provides no backward transition or archive reopen. Exceptional reopen authority, validation and audit are TBD.

Admin routing and Firestore writes require a trusted `admin: true` Firebase custom claim as a temporary bridge. Final role assignment infrastructure is not implemented; claims must never be self-assigned or stored as mutable user-profile fields.

Phase 1C.2B.2's request and Company Master mutations validate the same claim in Functions because Admin SDK access bypasses Firestore rules. No request-resolution UI is included in this phase.

Certificates (on-demand PDF, no stored PDF), optional QR and WhatsApp are in scope but deferred.
