# Gmail inbox and sending setup

The worker polls the Gmail inbox about every 30 seconds. New messages are queued, de-duplicated, and classified as customer inquiry, owner attention, financial, promotional, suspected spam, or uncertain. Customer, financial and owner-attention messages proceed to drafting for human review. Financial and owner-attention messages generate owner alerts; the drafting agent can also flag other messages needing a decision. Promotional, suspected spam and uncertain messages are retained for review without a draft or alert. Classification can be wrong, so review these categories regularly. No message is moved or deleted from Gmail, and replies are never sent automatically. Gmail polling does not require a public webhook, Google Pub/Sub, a domain MX change, or MCP.

The authenticated owner tools include a Customer activity dashboard for searching and filtering incoming emails and website inquiries. Messages received before the classification migration appear as unclassified and are not automatically backfilled. A category correction changes the dashboard label only; it does not reprocess the message, generate a draft or send an alert. The original classification reason remains visible. Classification failures are logged and retried through the existing queue; check worker logs for jobs that exhaust their retries.

Before deploying the new worker and API, run all database migrations. Coordinate the deployment so workers do not process mail while migration 008 marks existing records unclassified. For a test use synthetic messages, and verify customer, financial, promotional and ambiguous examples in the dashboard before relying on classifications. Do not use real customer data for testing.

## Google OAuth setup

1. In Google Cloud Console, select the project used for the website backend and enable the **Gmail API**.
2. Configure the OAuth consent screen. Add the mailbox owner as a test user if the app is in Testing; Google's refresh-token testing limit and expiry rules may require publishing/verification for ongoing use.
3. Create or use an OAuth client ID and secret. The existing `GMAIL_CLIENT_ID` and `GMAIL_CLIENT_SECRET` can be shared between Gmail sending and inbox polling.
4. In `backend/.env`, set those two OAuth client values, then from `backend/` run this command with the inbox address:

   ```powershell
   npx.cmd tsx scripts/gmail-inbox-authorize.ts presidentialxoticz@gmail.com
   ```

5. Open the authorization URL, sign in as the business inbox, and approve the read-only Gmail permission. The helper stores `GMAIL_INBOX_REFRESH_TOKEN`, `GMAIL_INBOX_ADDRESS`, and `OWNER_ALERT_EMAIL` in the ignored local `backend/.env`; it does not print the refresh token.
6. Configure the client ID, client secret, read-only refresh token, and inbox address in the production secret store on the **worker**. Set `OWNER_ALERT_EMAIL` to the same business address on both the worker and API. The API does not need the read-only inbox token; it reads sync status from PostgreSQL. Deploy the Gmail sending settings and `EMAIL_SENDING_ENABLED=true` on the API service too. Ensure the release runs `npm run db:migrate` against the production database before the new API starts; the current Railway API service has this pre-deploy command configured.
7. Ensure `ANTHROPIC_API_KEY` is set on the worker. Gmail messages become pending drafts only when the worker can call Anthropic.

The first sync establishes a checkpoint and considers messages received in the preceding five-minute overlap; it does not import the mailbox's full historical contents. Later polls use a persisted time cursor with a five-minute overlap and stable queue IDs. Before enabling polling for the first time, review any older unread messages directly in Gmail.

Use the protected `GET /admin/email/status` endpoint to confirm that Gmail is configured, inspect its last sync timestamp, and see whether drafts are awaiting review.

## Owner alert and outbound sender setup

Set `EMAIL_SENDING_ENABLED=true`, `MAIL_FROM`, and `OWNER_ALERT_EMAIL` on both the API and worker services. For Gmail API sending, also set `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, and `GMAIL_REFRESH_TOKEN` using the existing sender authorization flow. The sending refresh token needs Gmail `gmail.send` access; inbox polling uses a separate read-only `GMAIL_INBOX_REFRESH_TOKEN`. Alternatively configure SMTP host, port, TLS setting, user, and password. The worker queues prioritized inbound notifications; the API sends them from the durable outbox.

Each accepted website inquiry and its owner-alert outbox record are committed in the same database transaction. Order inquiry alerts include the uploaded design as an email attachment; the private object-storage copy and protected design-download API remain available. Inbound email attention alerts do not include attachments. The API retries failed notifications with exponential delays, up to five attempts. The protected `GET /admin/order-inquiries` response includes `owner_email_status` and `owner_email_attempts`; `GET /admin/email/alerts` shows alert delivery state for both inquiries and inbound email drafts. After correcting the provider configuration, an owner can retry a failed alert using:

```text
POST /admin/email/alerts/{alertId}/retry
Authorization: Bearer <ADMIN_API_TOKEN>
```

The retry endpoint only re-queues alerts marked `failed`; `pending`, `sending`, and `sent` alerts are not reset. Delivery can be uncertain if the provider accepts a message but the connection fails before confirmation, so check the provider mailbox before retrying manually after an ambiguous delivery.

## Test

Send a synthetic message to the configured inbox. Confirm the worker logs a completed Gmail sync, a pending draft appears in `GET /admin/replies/pending`, and no reply is sent until a human explicitly approves it. Submit a test website inquiry with a small supported design file; confirm the owner alert arrives with the design attached, the admin listing contains the inquiry and `owner_email_status` becomes `sent`, and the protected design-download endpoint returns the original file. Do not test using a real customer's message or approve a real customer reply during setup.
