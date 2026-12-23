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
