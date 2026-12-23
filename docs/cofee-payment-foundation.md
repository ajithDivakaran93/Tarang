# Cofee payment integration — Stage 1
Provider selected by product owner: Cofee. Reviewed SDK documentation: https://web.cofee.life/docs/sdk and https://www.npmjs.com/package/@cofee/checkout-web-sdk.

## Scope and acceptance
Internal, unexported Functions modules only. No callable, webhook, scheduler, client SDK, merchant credentials, deployment or payment activation. Only private test editions and active tester grants may reserve or submit. HR/company batches remain outside this slice. Stage 2 requires a separately reviewed public interface, sandbox merchant setup and successful end-to-end testing.

Actor: authenticated eligible participant with edition membership and test grant. Goal: one server-owned order for selected personal pending registrations. Server transaction reuses checkout validation and sums integer paise. Earliest existing deadline applies (48-hour registration reservation is not extended). Coordinator-only groups need no new member verification; each group fee is charged once. Exactly matching sorted selections reuse the order reference; overlapping selections fail. 1–50 entries and at most 400 distinct counter writes bound atomic settlement; unusually large legacy groups may need smaller selections. Existing read-only checkout stays disabled.

Internal flow:
1. Reserve an order and attach all registration references atomically. Server-generated SHA-256 merchant reference; no browser-supplied fees, branch, status or settlement.
2. Revalidate eligibility, associations, amount and deadline; claim submission atomically before making one sandbox POST. Cofee credentials must eventually come from backend managed secrets. Customer fields must eventually derive from verified server profile; adapter never persists them or the key. The API expects INR rupees; convert integer paise only at the adapter boundary.
3. Retrieve provider order via authenticated server GET, matching order ID, merchant reference, branch, INR and exact amount. API SUCCESS/processing is not payment success. Require success order state and valid zoned paid time; partial payments unsupported.
4. In one Firestore transaction re-read linked entries, verify amount/deadline/payer and increment confirmed counters without acquiring new capacity or altering solo holds; mark entries CONFIRMED/PAID and order PAID. Duplicate settlement returns terminal status; no double confirmation.
5. If any entry is expired, cancelled or otherwise unpayable, verified success becomes REFUND_PENDING without confirming any entry. This is a reconciliation marker, not an initiated refund. Corrupt data/counter mismatch fails closed. Expiry worker still releases holds normally. Withdrawal of a linked entry is blocked until a reviewed provider cancellation/retry flow exists.
6. Ambiguous POST remains SUBMITTING or CREATE_UNCERTAIN; recover via reference GET. Never retry POST automatically, even after lookup failure. No automatic unlink/new order or refund in this slice.

## Pending provider decisions / activation gates
- Confirm sandbox branch, API key privileges, response schema and timestamp formats using actual sandbox orders; sandbox endpoint only in this adapter.
- Confirm merchant-reference length/uniqueness constraints, provider idempotency, expiry/disable, webhook verification algorithm and replay controls, failure states, partial-payment configuration, refund API/manual responsibility, receipts and settlement reconciliation.
- Stage 2: authenticated callable and server profile derivation, safe order recovery/retry/withdrawal, SDK checkout, verified server polling/webhook handling, participant status feedback. No client callback may settle registration.
- Stage 3: authorized HR consolidated flow and admin reconciliation, receipts and reporting.
- No live funds, production gateway URL, or production secrets until separately approved and tested.

## Stage 2 — participant sandbox checkout (PR #53)
Implemented the `cofeeParticipantCheckout` callable with strict list/create/resume/check actions. It independently verifies eligible profile, edition membership, private test edition, current tester grant and exact configured edition; owner checks precede provider calls. Customer fields come from the verified profile. Server returns only sanitized order summaries and, for an unexpired verified pending order, the provider order ID, sandbox publishable key and environment. Browser callbacks (success, failure, close) all lead to server lookup; none is accepted as settlement evidence. A resumed order reuses the same provider order, and uncertain POSTs are recovered by reference, never repeated. Expired orders can be checked but not reopened. The order list is bounded to 100 per participant per edition for sandbox testing; more requires organizer assistance.

Participant Registration Fees keeps itemized new fees, linked order amounts, status checks and resume action. Pay Now requires the server quote and availability response. SDK version 0.3.1 is pinned; its distributed classic script is loaded from the Vite-bundled local asset only when checkout opens. It uses v1 with explicit sandbox environment (no SDK v2 auto-resume); Tarang's own recovery is server-driven. Navigation closes the overlay. Linked withdrawals remain blocked; closing the overlay is not cancellation of a provider order. In-place provider disable/unlink/retry of a terminal order, authenticated background/webhook reconciliation, and refunds remain unimplemented pending provider contract confirmation. Current server reconciliation is on-demand via the authenticated status-check or resume call; if the participant does not return before expiration, late success is marked for refund/reconciliation rather than reacquiring capacity. Do not enable live payments or rely on this slice as production-ready.

Backend configuration (all non-secret parameters, default disabled):
- `COFEE_SANDBOX_ENABLED=false`
- `COFEE_SANDBOX_EDITION_ID` exact private testing edition ID
- `COFEE_SANDBOX_BRANCH_ID` actual sandbox branch ID
- `COFEE_SANDBOX_PUBLISHABLE_KEY` sandbox browser key
- `COFEE_SANDBOX_API_KEY` Firebase Functions managed secret, never VITE/config source.

Provision secret in intended Firebase project interactively using `firebase functions:secrets:set COFEE_SANDBOX_API_KEY --project tarang-website` (do not paste secret in chat or commit). Use untracked Functions environment configuration for the nonsecret values, verify edition and merchant mapping, deploy callable then Hosting only after review and appropriate environment approval. Keep flag off until sandbox configuration and test scope approved. No credentials provisioned or deployments performed by this PR.

Acceptance: mock gateway tests for disabled flag, non-owner, revoked tester, successful coordinator-only group, exact order reuse, rejection of browser status, processing vs server verified payment; UI tests for callback not sufficient for success; Firestore client payment-order access remains denied. Existing five read-rule regression failures came from missing parent edition fixture docs; fixtures corrected without weakening production rules. Actual gateway SDK overlay, actual sandbox transactions, refunds, mobile responsive and browser acceptance remain pending.

### Sandbox configuration handoff (after PR #53)
A tracked `functions/.env.sandbox.example` provides only non-secret placeholders, disabled by default. Copy it to `functions/.env.tarang-website` for the testing Firebase project, or update the existing ignored `functions/.env` file without overwriting unrelated parameters. Do not duplicate conflicting values between the two files. Set the exact private test edition ID, Cofee sandbox branch ID and SDK publishable key locally; the secret remains in Firebase Secret Manager. The local configuration is deliberately not committed or transferred by a Git pull. Toggle the sandbox flag only when ready to test; live payment remains unsupported.

### Sandbox troubleshooting — unverified order
If a participant's order is CREATED, SUBMITTING or CREATE_UNCERTAIN and the server cannot verify a provider order, no checkout session is returned. The fees workspace explicitly reports that verification is pending. Resume continues to use the existing order and must not issue a duplicate create request after an ambiguous submission. Gateway diagnostics log only the operation, HTTP status or fixed validation reason; never credentials, customer details, response bodies or order references. Inspect these warnings before changing the sandbox API contract. Existing orders must not be unlinked or deleted as a recovery shortcut. Actual provider compatibility and recovery remain pending sandbox verification.
