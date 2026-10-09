# Gmail inbox and sending setup

The worker polls the Gmail inbox about every 30 seconds. All inbox messages are queued, de-duplicated, and passed through the agent workflow to create drafts for human review. Messages containing common financial indicators are queued for owner notification before Claude drafting; the agent also flags uncertain/high-stakes inquiries, urgent matters, complaints, legal/compliance issues, and other owner decisions. Routine mail remains monitored and drafted without automatically alerting the owner. The agent does not send replies automatically. Gmail polling does not require a public webhook, Google Pub/Sub, a domain MX change, or MCP.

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
