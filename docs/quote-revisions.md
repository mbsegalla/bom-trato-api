# Requested quote revisions

Deploy the additive migration `20261215120000_add_quote_revision_snapshot` and regenerate the Prisma client before starting the API. Existing history rows keep a null snapshot. No new environment variables or dependencies are required. Deploy this API before the web client.

A verified organization member with operational access can call `POST /api/organizations/:organizationId/quotes/:quoteId/revise` with the current integer `version`. The request must match the customer's change request on a sent proposal. A stale or ineligible transition returns 409. Manual decisions and replacement links are blocked while the current version needs revision. Cancellation remains available.

The transaction retains the quote ID, records the previous commercial terms, items and request on the private SENT to DRAFT history entry, increments the version and revokes all earlier links. The draft keeps the original validity. Edit an expired validity before sending. Each edit uses normal optimistic concurrency. Send and share the resulting version through the existing endpoints. No work order or receivable is created by revising.

Verify with a synthetic customer in staging. Request a change, reopen, edit a price and resend. Confirm that the original link is unusable, only the new link can decide, and the original amounts are visible in authenticated status history. Repeat the cycle and confirm only the final approval produces an order and any applicable initial receivable.
