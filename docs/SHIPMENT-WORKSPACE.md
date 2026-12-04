# Shipment Workspace

Open **فضای کار محموله** from the sidebar. Open the fictional shipment to try all five tools without creating a freight decision. The demo is one separate editable workspace per tenant; reopening it does not reset edits. To create a non-demo workspace, select a recommendation and open its workspace. Use the workspace list to reopen it later.

## PostgreSQL setup

Workspace storage defaults to in-memory for a local demo. To persist workspaces:

1. Provision PostgreSQL and apply `apps/api/db/workspaces.sql` using a migration role (for example, `psql -v ON_ERROR_STOP=1 -f apps/api/db/workspaces.sql` with the connection settings already supplied securely). Give the runtime role `SELECT`, `INSERT` and `UPDATE` on `shipment_workspaces`; it does not need schema modification or deletion privileges.
2. Set `CARGOIQ_WORKSPACE_DATABASE_URL` and `CARGOIQ_WORKSPACE_TENANTS` together with `CARGOIQ_API_KEYS`. Supply one unique stable workspace identifier per API key, in matching order. When rotating keys, preserve each tenant's identifier. Use TLS and secret injection appropriate to the deployment. The existing Compose file passes these variables through to the API.
3. API requests use the existing `x-api-key` header. For the browser, use an authenticated trusted gateway that supplies the key server-side; never expose keys in Vite environment variables or public client bundles. The unkeyed demo is a shared development tenant and is not for public deployment.

The workspace, events, document fields, internal decisions, and frozen quote snapshot survive restarts when PostgreSQL is configured. **Existing recommendation history, unaccepted RFQs/offers, and the separate tracking module still use memory.** Run a single API replica while those services are in-memory. Writes are revision-checked; after a conflict, reload before reapplying an edit. The list returns the latest 100 workspaces. Reviewer and owner names are manually supplied labels, not authenticated user identities or notifications.

## Import events

Paste up to 50 records per import. IDs are unique per workspace; exact repeat rows are ignored, and differing content with the same ID rejects the batch. Times are UTC (`YYYY-MM-DDTHH:mm:ssZ`), and kinds are `planned`, `estimated`, or `actual`. A missing actual makes a past planned date overdue; a still-open milestone with no report in the last 24 hours is marked stale. Manual/imported sources are supplied by the operator, not verified carrier feeds.

```csv
event_id,milestone,kind,event_at,reported_at,source
EX-1,Discharge,planned,2025-01-02T08:00:00Z,2025-01-01T10:00:00Z,Schedule export
EX-2,Discharge,estimated,2025-01-03T08:00:00Z,2025-01-01T12:00:00Z,Forwarder update
```

Open an exception from an overdue planned milestone, compare the entered recovery options, and record an internal approval or rejection. Enter packing list and draft bill-of-lading fields to check shipment reference, package count and gross weight. A mismatch can be assigned to a named reviewer. Neither workflow issues documents, requests customs clearance, or changes a booking.

## Quote-to-invoice audit

Record an offer using the existing RFQ panel, then load it into the workspace. Enter one unique code per accepted quote line. Quote lines must be in USD and add up to the recorded offer, to the cent. Acceptance freezes the baseline; changing an RFQ offer later does not rewrite it. Enter invoice lines with the same format (other three-letter currency codes are accepted for mismatch detection).

```csv
code,amount,currency
FREIGHT,250.00,USD
HANDLING,50.00,USD
```

The review flags duplicate, missing, unexpected, currency-mismatched, and amount-mismatched lines. It does not infer a rate, convert currencies, send disputes, or issue payments.
