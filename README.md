# Presidential Xoticz

Presidential Xoticz is a responsive brand and services website for a Sacramento-based custom apparel and printing business. It introduces the brand, describes its services, answers common ordering questions, and lets visitors send a custom-order request with a design file.

This is a marketing and inquiry site, not a full online store: it does not provide product checkout, inventory, or payment processing. Customers submit a request for follow-up about pricing, a proof, and timing.

## What visitors can do

- Explore the home page, brand story, services, and Customer Creed.
- Learn about direct-to-film (DTF) graphic printing, custom apparel, drinkware and accessories, and larger orders for teams or businesses.
- Review the FAQ, including accepted design-file formats and the typical response window.
- Start a custom-order request with contact details, item and quantity information, design notes, a rush-order preference, and a design file.
- Use the layout on web, iOS, or Android. The navigation and page layout adapt to smaller screens.

The order form accepts PNG, JPG/JPEG, PDF, AI, and SVG design files up to 10 MB. A design file is required to submit. Requests are sent over HTTPS to the separate backend API, saved in PostgreSQL, and design files are stored in a private S3-compatible object-storage bucket. Only a human owner using the authenticated admin API can review requests and download designs. The form does not collect payment credentials; visitors should not include payment details, passwords, government IDs, or other sensitive personal information in their notes or uploads.

## Technology

- Expo and React Native provide the application and shared mobile/web UI.
- React Native Web and Metro render and bundle the browser version.
- TypeScript is used with strict type checking.
- The separately deployed Node.js backend accepts order requests; private S3-compatible storage holds the design uploads.
- A Supabase client is available as an optional integration scaffold, but the current pages do not use it or require a database.

## Requirements

- Node.js LTS and npm.
- For Android development: Android Studio and an Android SDK/device or emulator.
- For iOS development: macOS with Xcode, or Expo Go on an iOS device.

## Run the website locally

Open a PowerShell terminal in the project folder (the folder containing `package.json`). Dependencies are already installed for this project, so start the web development server with:

```powershell
npm.cmd run web
```

Expo prints the local URL in the terminal (usually `http://localhost:8081`). Open that address in a browser. Leave the development server running while testing; press `Ctrl+C` in the terminal to stop it.

If dependencies are missing (for example, after downloading a fresh copy of the project), install them once and then start the server:

```powershell
npm.cmd install
npm.cmd run web
```

Use `npm.cmd` in PowerShell if `npm` reports that script execution is disabled. In Command Prompt or other shells, the equivalent commands are `npm run web` and `npm install`.

To create a static production web export:

```powershell
npm.cmd run typecheck
npm.cmd run build:web
```

The export is written to `dist/`. This command builds the site but does not publish it.

### Deploy the website

Deploy the contents of `dist/`
 to a static web host such as Vercel, Netlify, or Cloudflare Pages. Configure the host with:

- **Project/root directory:** the folder containing this `package.json`.
- **Build command:** `npm run build:web` (use `npm.cmd run build:web` in PowerShell).
- **Output/publish directory:** `dist`.
- **Build environment variable:** set `EXPO_PUBLIC_BACKEND_URL` to the public HTTPS base URL of the backend API.

Expo embeds `EXPO_PUBLIC_` values into the browser bundle at build time. Add or change the variable in the hosting provider's build settings before triggering a new deployment; changing it after the build requires a rebuild. It is a public form identifier, not a secret. Do not put private API keys or credentials in `EXPO_PUBLIC_` variables.

Before launch, verify the production website URL on desktop and mobile, submit a test inquiry with a sample design, confirm it appears in the backend, and download the file through the owner-only API. Check the browser console and backend logs. The on-page notice explains that details are sent to the backend and designs are stored privately, but it is not a complete business privacy policy. Publish a business-specific policy naming the actual hosting/storage providers and explaining use, access, retention/deletion, contact details, and applicable customer privacy rights. Confirm business contact details, service claims, response expectations, and brand assets.

### Pre-deploy checks

Run these from the project folder before publishing:

```powershell
npm.cmd run typecheck
npm.cmd audit
npm.cmd run build:web
```

The dependency audit currently reports advisories in the Expo/React Native dependency tree. The available automatic audit fixes propose major-version downgrades, so they have not been applied. Review the advisories and update to compatible, patched Expo SDK dependencies as a deliberate upgrade before treating the dependency audit as clean. Avoid `npm audit fix --force` without reviewing and testing its proposed dependency changes. Direct dependencies are pinned to the versions used for this tested Expo SDK rather than floating on `latest`; use the lockfile and `npm ci` for reproducible deployment installs.

## Run on a phone or emulator

Start Expo's development server:

```powershell
npm.cmd start
```

Follow the Expo terminal instructions to open the app in Expo Go or connect an emulator. You can also use the convenience scripts:

```powershell
npm.cmd run android
npm.cmd run ios
```

These native workflows require the relevant platform tooling listed above. The web app is the simplest way to preview the site.

## Connect the custom-order form to the backend

The website posts the form and design file as multipart HTTPS data to `POST /public/order-inquiries`. The request is saved in PostgreSQL; its private design upload goes to S3-compatible storage. Configure the backend and its storage before enabling the site. For local web development:

```powershell
Copy-Item .env.example .env.local
```

Set the frontend API URL in `.env.local` (if the file already exists, edit it instead of copying over it):

```dotenv
EXPO_PUBLIC_BACKEND_URL=http://localhost:3001
```

In the backend's `backend/.env`, set `API_CORS_ALLOWED_ORIGINS=http://localhost:8081`, `S3_BUCKET`, and `S3_REGION`. Configure backend credentials for a private S3-compatible bucket (see the backend setup section below), then apply migrations with `npm.cmd run db:migrate`. Restart both the Expo server and backend after changing environment values. For production set `EXPO_PUBLIC_BACKEND_URL` to the deployed HTTPS API and `API_CORS_ALLOWED_ORIGINS` to the exact website origin (scheme, hostname, and port, without a path). Expo embeds public environment values at build time; rebuild/redeploy after changing them. Do not put storage credentials, admin tokens, or any other private values in `EXPO_PUBLIC_` variables.

The website does not submit to Formspree anymore. Existing Formspree forms may remain in the account, but new requests from this code go only to the backend. Form inquiries are not automatically fed to the inbound-email AI worker, emailed, approved as quotes, or charged. The owner reviews them through the authenticated backend API.

## Optional Supabase configuration

No Supabase project is needed to run the current website. The unused client scaffold in `lib/supabase.ts` is enabled only when both of the following are set in `.env.local` to a valid HTTPS project URL and a public anon key:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
```

Only use the public anon key in this client application. Never expose a Supabase service-role key or other secret in an `EXPO_PUBLIC_` variable. Before adding database-backed features, define the required schema, enable row-level security for every table, and create policies that deny access by default.

## Backend foundation (separate from the website)

The `backend/` folder is a separately deployed Node.js/TypeScript service for the inbound-email workflow. It does not run inside the static Expo site:

```text
Inbound email provider
  -> provider-specific auth/signature + payload adapter
  -> Redis/BullMQ queue
  -> worker -> PostgreSQL + Claude reply draft
  -> human review -> authenticated, explicit Gmail API or SMTP send
  -> PostgreSQL audit log
```

Provider-specific adapters are included for Mailgun inbound JSON, Postmark inbound JSON, and SendGrid Inbound Parse form posts. Gmail and Microsoft 365 inboxes can also be polled directly; all routes feed the same normalized, de-duplicated queue. The agent treats incoming mail as untrusted, reads only approved facts from `business_context` when a read-only DB connection is supplied, and creates drafts only. Sending is disabled by default and requires an authenticated human to review and submit the edited subject and body. Owner order-alert emails are committed to a database outbox with each inquiry and retried automatically; delivery status is included in the authenticated inquiry listing. The project has no review dashboard yet; the protected admin API is an integration point, not a public customer endpoint.

The website's custom-order form now posts to this backend's `/public/order-inquiries` endpoint. It validates the fields and file signature, saves inquiry details to PostgreSQL, and writes the required private design file to S3-compatible storage. The API provides authenticated owner-only listing and file download endpoints; there is not yet an owner dashboard. These website submissions are deliberately separate from inbound email jobs and do not automatically invoke the AI agent. Instead, the API queues a durable owner alert for each inquiry, and the agent routes financial/owner-sensitive inbound mail to the same retryable owner outbox while monitoring all inbox messages. Routine inbound mail is still drafted but does not automatically alert the owner. The inbound email adapters still reject attachments (HTTP 422). Configure database and bucket backups, TLS, access control, retention/deletion, malware scanning, abuse protection, and incident handling before using this for real customer information. Do not expose the admin API publicly without additional access controls (for example, a VPN or identity-aware proxy).

### Run the backend locally

Requires Node.js 22+, npm, and Docker Desktop with Docker Compose. If `docker` is not recognized in PowerShell, install Docker Desktop for Windows from [Docker's official installation page](https://docs.docker.com/desktop/setup/install/windows-install/) (the per-user installation with the WSL 2 backend is recommended):

1. Run the installer and choose the WSL 2 backend when offered.
2. If the installer reports that WSL is missing, open **PowerShell as Administrator**, run `wsl --install`, then restart Windows. Open Docker Desktop after restarting and wait until it reports that Docker is running.
3. Close and reopen VS Code/PowerShell so the Docker CLI is on `PATH`.
4. Verify the install:

   ```powershell
   docker --version
   docker compose version
   wsl --status
   ```

From the project folder, copy the backend environment template and start PostgreSQL/Redis:

```powershell
Set-Location .\backend
Copy-Item .env.example .env
docker compose up -d postgres redis
docker compose ps
```

If PowerShell says `.env` already exists, do not overwrite it; edit the existing file. Edit `backend/.env`: set independent random values for `INBOUND_WEBHOOK_SECRET` and `ADMIN_API_TOKEN`, add your Anthropic API key if you are running the email worker, and configure `API_CORS_ALLOWED_ORIGINS` plus private S3-compatible storage as described below. Generate a value with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and run it separately for each secret. Keep quotes off the values, do not share the secrets, and never commit `.env` or use the example database password in production.

#### Configure private design-file storage

Create a private bucket in an S3-compatible object-storage service. Disable public access and public object listing; uploads are read through the backend only. Enable the provider's encryption-at-rest controls and configure bucket lifecycle/retention and backups to match the business privacy policy. Use a backend-only identity/role restricted to `PutObject`, `GetObject`, and `DeleteObject` under the `order-inquiries/*` prefix. Prefer workload/instance credentials over long-lived keys. If using access keys, set both `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` in the backend secret store, never in website settings. This implementation does not automatically delete inquiry records or files; without a configured retention/lifecycle policy they remain stored.

Set the following backend environment values:

```dotenv
S3_BUCKET=your-private-bucket
S3_REGION=your-bucket-region
S3_ENDPOINT=
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=
S3_FORCE_PATH_STYLE=false
API_CORS_ALLOWED_ORIGINS=http://localhost:8081
```

Leave `S3_ENDPOINT` empty for AWS S3. For another compatible provider, use the endpoint and region values it documents; set `S3_FORCE_PATH_STYLE=true` only if that provider requires path-style requests. Apply the database migrations after configuring PostgreSQL. Do not use public buckets or public object URLs for customer designs.

In production, set `API_CORS_ALLOWED_ORIGINS` to the exact static website origin, for example `https://www.example.com` (comma-separated if there are multiple allowed origins). CORS is not authentication: the public form endpoint is rate-limited, and owner endpoints still require the admin bearer token. If an origin is not configured, browser submissions from it are rejected.

Install backend dependencies, compile the service, and apply the initial schema:

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd run db:migrate
```

Start the API and worker in separate PowerShell terminals from `backend/`:

```powershell
npm.cmd run dev:api
npm.cmd run dev:worker
```

The local API listens on `http://localhost:3001`. Set the frontend's `.env.local` value to `EXPO_PUBLIC_BACKEND_URL=http://localhost:3001`; the local API permits `http://localhost:8081` by default in development. `GET /healthz` is a liveness check; `GET /readyz` checks PostgreSQL and Redis. `docker compose down` stops local services; named volumes retain local development data. The database ports are bound to localhost only. Docker Compose credentials are for local use only.

To test the form locally, configure a private test bucket, apply migrations, start the API, set both local environment values above, and restart Expo. Submit the form with a harmless sample design. Then, from a PowerShell terminal, review the newest request and download its file through the protected API:

```powershell
$env:ADMIN_API_TOKEN = "the backend admin token"
$headers = @{ Authorization = "Bearer $env:ADMIN_API_TOKEN" }
$inquiries = Invoke-RestMethod -Uri "http://localhost:3001/admin/order-inquiries" -Headers $headers
$inquiries.inquiries | Select-Object id, customer_name, order_type, design_file_name, received_at
$id = $inquiries.inquiries[0].id
Invoke-WebRequest -Uri "http://localhost:3001/admin/order-inquiries/$id/design" -Headers $headers -OutFile ".\sample-design-download"
```

Do not paste an admin token into website code or a frontend environment variable. The owner endpoints currently have no UI; keep the token in a private terminal/secret manager and protect the API behind trusted access controls.

### Set up one inbound email provider

Choose **one** provider for the business inbox. The adapters are separate; you do not need to create accounts at all three providers. A real provider cannot deliver webhooks to `localhost`: first deploy the API at a public HTTPS address, or use a temporary HTTPS tunnel only for non-production testing. Keep the worker, PostgreSQL, and Redis running. Keep `EMAIL_SENDING_ENABLED=false` while testing; the agent creates drafts and does not automatically reply.

#### Mailgun (recommended adapter)

1. Create a Mailgun account and add a **dedicated receiving subdomain** (for example, `inbound.example.com`) in Mailgun. Do not switch your main business domain's MX records unless you intend to move all its email receiving to Mailgun. Publish the exact DNS verification records Mailgun shows (including MX records for the receiving subdomain) at your domain's DNS host. Wait for Mailgun to verify the domain.
2. In Mailgun's account/webhook settings, copy the webhook signing key. Put it in `backend/.env` as `MAILGUN_WEBHOOK_SIGNING_KEY`. This is a private backend secret; do not use it in the React app. Restart the API after changing `.env`.
3. Deploy the backend API behind HTTPS and set Mailgun's inbound forwarding destination to:

   ```text
   https://YOUR_API_HOST/webhooks/inbound-email/mailgun.json
   ```

   The `.json` suffix is important: Mailgun uses JSON and includes its `X-Mailgun-Timestamp` and `X-Mailgun-Signature` headers on this route. The server verifies the signature before adding a message to the queue.
4. Add a Mailgun inbound route for the receiving subdomain that forwards matching mail to the URL above and then stops route processing. Use the exact receiving-domain and route configuration Mailgun documents for your account.
5. Send a test email **without an attachment** to an address at the receiving subdomain. The public API should return `200 OK`; then check the worker terminal and PostgreSQL for the processed email and a pending draft. The provider dashboard showing a successful delivery alone does not confirm the agent/queue completed the job.
6. If the provider reports `401`, verify that the signing key is the Mailgun **webhook signing key** (not an API key) and that the public HTTPS proxy preserves the `X-Mailgun-*` headers and raw request body. `400` means the JSON didn't match the expected email fields; `422` means the email included attachments, which this worker currently rejects.

#### Postmark alternative

1. Create a Postmark account and an **Inbound** server. Configure inbound email forwarding and verify the dedicated inbound domain/MX records using the instructions in Postmark.
2. Create long, random URL-safe values for `POSTMARK_WEBHOOK_USER` and `POSTMARK_WEBHOOK_PASSWORD` in the backend environment.
3. Set the Inbound server's webhook URL to `https://USER:PASSWORD@YOUR_API_HOST/webhooks/inbound-email/postmark`, substituting your actual credentials. Keep these credentials private; special URL-reserved characters must be percent-encoded. Configure the same values in the API's environment and restart it.
4. Send a test message without an attachment. Postmark should receive `200 OK`. Confirm the worker created a draft. This endpoint uses HTTPS plus Basic Auth because this adapter does not verify a Postmark-signed request body.

#### SendGrid alternative

1. Create a SendGrid account, configure a dedicated inbound parsing subdomain, and add the MX record SendGrid specifies.
2. Set unique random `SENDGRID_WEBHOOK_USER` and `SENDGRID_WEBHOOK_PASSWORD` secrets in the backend environment.
3. In SendGrid **Settings → Inbound Parse**, add the receiving host and set the destination to `https://USER:PASSWORD@YOUR_API_HOST/webhooks/inbound-email/sendgrid`. The route accepts URL-encoded or multipart form fields. The current adapter rejects file attachments.
4. Send a no-attachment test message and confirm SendGrid gets `200 OK` and the agent worker creates a draft. This endpoint uses HTTPS plus Basic Auth.

The Postmark and SendGrid Basic Auth routes depend on the provider actually sending credentials from the URL to the webhook; verify that behavior with a staging inbox first. If the service strips URL credentials or disallows them, don't disable authentication—add a provider-supported authentication method/verified proxy integration instead.

Do not set multiple provider credentials unless you intend to operate multiple independent inbound routes. Do not point production customer email at an unverified endpoint.

### Backend configuration and API

See `backend/.env.example` for all settings. `ANTHROPIC_API_KEY` is required for Claude reply drafts. Create your own API key in the [Anthropic Console](https://console.anthropic.com/settings/keys) and ensure API billing is set up. The default model is Claude Haiku 4.5 (`claude-haiku-4-5-20251001`); choose a model available to your Anthropic account before changing `ANTHROPIC_MODEL`. From PowerShell in `backend/`, run:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\set-anthropic-key.ps1
```

The script prompts without echoing the key and writes it to the existing `backend/.env` without displaying it. It does not create or reveal an API key. Restart the worker after saving; from `backend/`, run `npm.cmd run dev:worker`. Incoming mail is sent to Anthropic to draft a reply; review Anthropic's API data-handling terms and disclose this processing in your business privacy policy before routing customer email. The agent only drafts replies: it does not send email automatically. `EMAIL_SENDING_ENABLED` defaults to `false`; Gmail API or SMTP settings are required before setting it to `true`. To poll a Gmail inbox, follow [Gmail inbox setup](./backend/GMAIL_SETUP.md). Do not put any backend credentials in `EXPO_PUBLIC_` variables or the frontend hosting configuration. Never commit `.env` or paste API keys into chat.

### Square quote payments (owner approval first)

Payments are not connected to the website order form. The customer submits an inquiry; the owner reviews it, decides the final quote, and explicitly creates/approves that quote through the protected backend API. The owner chooses the first payment as either a deposit or the full amount, and can later request additional payments up to the unpaid balance. Creating a payment link does **not** email it: sending the checkout link is a separate, explicit owner action. The AI worker cannot approve quotes, set prices, create checkout links, or send payment requests.

1. Create a Square Developer account and an application in the Square Developer Dashboard. Start in **Sandbox** and use its sandbox access token and a sandbox location ID. Configure the backend environment (never the Expo/frontend environment):

   ```dotenv
   SQUARE_ENVIRONMENT=sandbox
   SQUARE_ACCESS_TOKEN=your_sandbox_access_token
   SQUARE_LOCATION_ID=your_sandbox_location_id
   SQUARE_MERCHANT_ID=your_sandbox_merchant_id
   SQUARE_API_VERSION=2025-10-16
   SQUARE_WEBHOOK_SIGNATURE_KEY=
   SQUARE_WEBHOOK_NOTIFICATION_URL=https://YOUR_API_HOST/webhooks/square/payments
   SQUARE_CHECKOUT_REDIRECT_URL=https://YOUR_WEBSITE_HOST/payment-return
   ```

   The redirect URL is optional and is only where Square sends the browser after hosted checkout; the application does not trust it to confirm payment. Keep the Square token private. Confirm the API version is still supported by Square before launch.
2. Deploy the API to a publicly reachable HTTPS hostname. In the Square Developer Dashboard, add a webhook subscription for that exact destination URL and the `payment.updated` event. Copy the subscription's **signature key** into `SQUARE_WEBHOOK_SIGNATURE_KEY`. Set `SQUARE_WEBHOOK_NOTIFICATION_URL` to the exact URL entered in Square (including scheme, host, path, and any path prefix); Square's signature is verified against that URL and the raw request body. Restart/redeploy the API after changing secrets. Do not put Square secrets in the website.
3. Apply database migrations and run the API, worker, PostgreSQL, and Redis as described above. The migration runner applies numbered SQL files once and records them in `schema_migrations`. Confirm `GET /readyz` succeeds before accepting requests.
4. Use the sandbox checkout and Square's sandbox payment methods to verify the flow end-to-end. A `payment.updated` webhook must be received and signature-verified before a quote is marked paid. Check `GET /admin/quotes` for each quote's payment links, amounts, and statuses. Do not use real cards or real customers while in sandbox.
5. For live payments, complete Square's business/account activation requirements, switch to a production access token, production location and merchant IDs, set `SQUARE_ENVIRONMENT=production`, and create a separate production webhook subscription/signature key. Use production HTTPS, restrict the admin API behind a VPN or identity-aware proxy, and test the production configuration with a low-risk owner-controlled transaction before inviting customers.

Quote/payment-link creation is deliberately disabled until the Square access token, location ID, merchant ID, webhook signature key, and exact HTTPS notification URL are all configured. The `/send` endpoints also require tested Gmail API or SMTP settings and `EMAIL_SENDING_ENABLED=true`; configure a legitimate business sending domain/provider and SPF/DKIM/DMARC before emailing customers. If mail delivery is not ready, do not assume the backend sent anything.

The initial-payment quote endpoint requires a bearer admin token and expects integer USD cents. Example (run from PowerShell; substitute safe test data and keep the token private):

```powershell
$headers = @{ Authorization = "Bearer $env:ADMIN_API_TOKEN" }
$quote = @{
  customerName = "Sandbox Customer"
  customerEmail = "customer@example.com"
  description = "Custom order, sandbox test"
  totalAmountCents = 10000
  firstPaymentAmountCents = 3000
  firstPaymentKind = "deposit"
} | ConvertTo-Json
$created = Invoke-RestMethod -Method Post -Uri "https://YOUR_API_HOST/admin/quotes" -Headers $headers -ContentType "application/json" -Body $quote
$created
```

Creating the quote returns a hosted Square URL but does not send it. After reviewing the returned quote/payment URL, explicitly send the first payment request:

```powershell
Invoke-RestMethod -Method Post -Uri "https://YOUR_API_HOST/admin/payment-links/$($created.payment.id)/send" -Headers $headers
```

After the deposit is confirmed, create a payment request for an amount no greater than the available, unpaid, unreserved balance. Review the returned URL and explicitly send it:

```powershell
$payment = @{ amountCents = 7000 } | ConvertTo-Json
$nextPayment = Invoke-RestMethod -Method Post -Uri "https://YOUR_API_HOST/admin/quotes/$($created.id)/payment-links" -Headers $headers -ContentType "application/json" -Body $payment
Invoke-RestMethod -Method Post -Uri "https://YOUR_API_HOST/admin/payment-links/$($nextPayment.id)/send" -Headers $headers
```

Admin payment endpoints:

- `GET /admin/quotes` — list the most recent quotes with linked requests and payment/email statuses.
- `POST /admin/quotes` — create an owner-approved quote and its first Square checkout link. Body: `customerName`, `customerEmail`, `description`, `totalAmountCents`, `firstPaymentAmountCents`, and `firstPaymentKind` (`deposit` or `full`).
- `POST /admin/quotes/:id/payment-links` — create a later payment link. Body: `{ "amountCents": 7000 }`. The backend locks the quote while reserving a payment and prevents total requested/paid amounts from exceeding the quote.
- `POST /admin/payment-links/:id/send` — explicitly email one pending payment link. Sending is one-shot: if the result is uncertain, check the mail provider before taking action to avoid sending a duplicate.
- `POST /admin/payment-links/:id/regenerate` — retry a failed/pending Square link with the same idempotency key. Resolve this before making a different payment request.

Every endpoint above requires `Authorization: Bearer <ADMIN_API_TOKEN>`. The website does not currently provide an owner quote-management UI; order inquiries are separate from the Square quote/payment API, so an owner must review a request and create an approved quote manually. Square hosts checkout, so this application does not collect or store card numbers. Do not treat a browser redirect or customer screenshot as proof of payment; rely on the signed Square webhook and reconcile the Square dashboard against backend status. An amount mismatch, extra payment against a previously paid link, or payment against a quote already held for review is flagged for manual reconciliation; the backend does not automatically issue refunds.

Configure the credentials for the provider you choose in the backend environment (locally in `backend/.env`; in production in the API service's secret manager):

| Provider | Required settings | Webhook URL |
| --- | --- | --- |
| Mailgun | `MAILGUN_WEBHOOK_SIGNING_KEY` from Mailgun's webhook settings | `https://YOUR_API_HOST/webhooks/inbound-email/mailgun.json` |
| Postmark | `POSTMARK_WEBHOOK_USER` and `POSTMARK_WEBHOOK_PASSWORD` | `https://USER:PASSWORD@YOUR_API_HOST/webhooks/inbound-email/postmark` |
| SendGrid | `SENDGRID_WEBHOOK_USER` and `SENDGRID_WEBHOOK_PASSWORD` | `https://USER:PASSWORD@YOUR_API_HOST/webhooks/inbound-email/sendgrid` |

Use HTTPS and generated, URL-safe credentials for Basic Auth; configure the same credentials in the provider destination URL and backend environment. Ensure the reverse proxy preserves the `Authorization` header. In the provider dashboard, configure inbound forwarding/parse for a dedicated business email subdomain and its required MX records. Mailgun's URL must end in `.json` so Mailgun uses JSON and provides the signature headers. Do not use a sending-event webhook instead of an inbound-email webhook. Keep secrets in the backend secret manager, never in website environment variables, source control, or public frontend code.

Normalized webhook payload shape (the adapters perform this conversion automatically):

```json
{
  "id": "provider-message-id",
  "from": "customer@example.com",
  "to": "business@example.com",
  "subject": "Question about custom shirts",
  "text": "I would like to ask about a custom order.",
  "receivedAt": "2026-10-03T12:00:00Z"
}
```

The provider adapters limit raw requests to 256 KB and normalized message text to 30,000 characters, reject attachments, and de-duplicate queue jobs by provider message ID. They acknowledge successful queueing with `200 OK` (provider-compatible). The generic normalized endpoint remains available and returns `202`; it requires `x-webhook-timestamp` (Unix seconds) plus `x-webhook-signature` (`sha256=` followed by HMAC-SHA256 of `timestamp + "." + exact raw request body`, keyed with `INBOUND_WEBHOOK_SECRET`); it uses a five-minute replay window.

- `POST /webhooks/inbound-email` — verify and enqueue a normalized inbound email; responds `202`.
- `POST /webhooks/inbound-email/mailgun.json` — Mailgun JSON forwarding route; verify with `MAILGUN_WEBHOOK_SIGNING_KEY`. Configure the Mailgun forward URL to end with `.json`, as required for its JSON webhook payload and signature headers.
- `POST /webhooks/inbound-email/postmark` — Postmark inbound JSON route; configure Basic Auth on its webhook URL to match `POSTMARK_WEBHOOK_USER` and `POSTMARK_WEBHOOK_PASSWORD`.
- `POST /webhooks/inbound-email/sendgrid` — SendGrid Inbound Parse multipart or URL-encoded route; configure Basic Auth on the webhook URL to match `SENDGRID_WEBHOOK_USER` and `SENDGRID_WEBHOOK_PASSWORD`.
- `POST /public/order-inquiries` — public multipart endpoint used by the website order form; requires valid form fields and one design file up to 10 MB, stores the inquiry in PostgreSQL and the private file in S3-compatible storage, and responds `201` with an inquiry ID. The owner alert includes the uploaded design as an email attachment; rate limited; browser requests must use an origin listed in `API_CORS_ALLOWED_ORIGINS`.
- `GET /admin/order-inquiries` — list the most recent order inquiries, design-file metadata, and owner alert status/attempt count; requires `Authorization: Bearer <ADMIN_API_TOKEN>`.
- `POST /admin/order-inquiries/:id/alert/retry` — retry an owner alert in `failed` status; requires the admin bearer token.
- `GET /admin/email/status` — check configured inbound sources, Gmail's most recent sync, enabled sending, and the number of pending reply drafts; requires the admin bearer token.
- `GET /admin/email/alerts` — list owner notification status for order inquiries and inbound reply drafts; requires the admin bearer token.
- `POST /admin/email/alerts/:id/retry` — retry a failed owner notification after fixing delivery configuration; requires the admin bearer token.
- `GET /admin/order-inquiries/:id/design` — download a design through the backend; requires the same admin token. Files are never exposed through public object URLs.
- `GET /admin/replies/pending` — list pending drafts. Requires `Authorization: Bearer <ADMIN_API_TOKEN>`.
- `POST /admin/replies/:id/send` — explicitly approve and send a human-reviewed draft. Requires the same bearer token, enabled Gmail API or SMTP delivery, and JSON `{ "subject": "...", "bodyText": "..." }`. This sends real email; protect the token and endpoint.

Set `BUSINESS_CONTEXT_DATABASE_URL` to a separate PostgreSQL account that has `SELECT` access only to the `business_context` table. For example, create a dedicated role and grant it `CONNECT` on the application database, `USAGE` on schema `public`, and `SELECT` on `public.business_context`; do not reuse the worker's write-capable `DATABASE_URL`. If this read-only URL is unset, the agent receives no business facts. Keep customer and order data out of the context table; only add reviewed, non-sensitive business facts. The agent sends inbound sender, subject, and message text to Anthropic Claude to prepare drafts; review Anthropic's API data-handling terms and disclose this processing in your business privacy policy before routing real customer messages. Run the API and worker as separate long-lived services from the same production image (`node dist/src/api.js` and `node dist/src/worker.js`). The included Dockerfile builds that image; deploy PostgreSQL and Redis as persistent, backed-up services.

In production, use TLS for public API traffic (normally terminated at a trusted reverse proxy), PostgreSQL, Redis, and SMTP; configure `DATABASE_URL` and `REDIS_URL` for the secured managed services. The included per-instance rate limiter is only a basic safeguard; use shared rate limiting at the gateway for multiple API instances. Restrict the admin API using a VPN or identity-aware proxy and rotate credentials. Keep the manual queue/database retention and backup/deletion policies consistent with the business privacy notice. A `send_uncertain` reply means the delivery result could not be confirmed—check the mail provider before taking any action, to avoid a duplicate reply.

Production activation still requires deployment-specific credentials and a real test: configure the backend URL, API origin allowlist, private bucket, migrations, Gmail/Microsoft/provider credentials, and mail sender settings. The website-to-backend form integration is implemented. Test the form from the deployed HTTPS website; check that `GET /admin/order-inquiries` shows the design metadata and owner alert status, download its design through the protected endpoint, and verify the private object is present. Also test inbound Gmail or the selected provider with a staging message, verify a pending draft appears, and test explicit human-approved sending. Check failed owner alerts and use the retry endpoint after resolving the mail-provider issue.

Provider setup references: [Mailgun receiving messages](https://documentation.mailgun.com/docs/mailgun/user-manual/receive-forward-store/receive-http) and [webhook signatures](https://documentation.mailgun.com/docs/mailgun/user-manual/webhooks/securing-webhooks); [Postmark inbound email parsing](https://postmarkapp.com/developer/user-guide/inbound/parse-an-email); [SendGrid Inbound Parse webhook](https://www.twilio.com/docs/sendgrid/for-developers/parsing-email/setting-up-the-inbound-parse-webhook).

## Useful commands

| Command | Purpose |
| --- | --- |
| `npm.cmd install` | Install project dependencies (needed for a fresh copy or if dependencies are missing). |
| `npm.cmd run web` | Start the web development server. |
| `npm.cmd start` | Start the Expo development server for web or native testing. |
| `npm.cmd run build:web` | Export the production web app to `dist/`. |
| `npm.cmd run android` | Start Expo and open the Android target. |
| `npm.cmd run ios` | Start Expo and open the iOS target. |
| `npm.cmd run typecheck` | Run the TypeScript type checker without emitting files. |
| `npm.cmd audit` | Check installed dependency versions for known advisories. |

Backend commands (run from `backend/`): `npm.cmd ci`, `npm.cmd run build`, `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run db:migrate`, `npm.cmd run dev:api`, and `npm.cmd run dev:worker`.

## Project layout

| File or folder | Purpose |
| --- | --- |
| `App.tsx` | App shell, responsive navigation, home page, services page, and shared footer. |
| `HomepageSections.tsx` | Home page content, service highlights, proof points, and FAQ. |
| `AboutPage.tsx` | Brand story, mission, and values. |
| `CreedPage.tsx` | Customer service principles. |
| `OrderPage.tsx` | Custom-order form, file selection/validation, and multipart submission to the backend. |
| `lib/supabase.ts` | Optional Supabase client scaffold; not currently used by the pages. |
| `app.json` | Expo app and web metadata. |
| `package.json` | Dependencies and the commands listed above. |
| `backend/` | Separately deployed inbound-email API, queue worker, migration, and local PostgreSQL/Redis setup. |
| `Brandy Glass.png` | Brand emblem shown in the home page hero. |
| `New York Skyline.png` | Image asset included in the project; it is not currently referenced by the app source. |

## Customer feedback form

The site has a **Feedback** page (menu, footer link, or `https://www.presidentialxoticz.com/#feedback`, which is handy for a QR code on thank-you cards). It asks for the order number, items purchased, overall and quality ratings (1–5), fit, what the customer loves, whether they would shop again, and their name and email. What to improve and phone number are optional, as are two checkboxes (early-access emails, permission to share comments with first name only).

The page posts JSON to `POST /public/feedback` (rate limited to 10 per hour per connection, with a hidden honeypot field). The backend validates every answer, stores it in the `customer_feedback` table (migration `009_customer_feedback.sql`), and, when owner alerts are configured, queues an owner alert email with the full response through the same retrying outbox used for order inquiries. `GET /admin/feedback` (admin bearer token) lists the newest 100 responses with their alert status.

To receive the alert emails, set `OWNER_ALERT_EMAIL=info@presidentialxoticz.com` in the backend service and make sure outbound email (Gmail API or SMTP) is configured and enabled. Run `npm.cmd run db:migrate` in `backend/` after deploying so the new table exists.

## Owner website editor

Open https://www.presidentialxoticz.com/#admin and enter the API's ADMIN_API_TOKEN as the access key. The owner can type a plain-language request (interpreted by Claude through the backend, which only allows the fixed text fields in backend/src/site-content.ts) or edit fields directly; every change is previewed, audited, and can be undone. Overrides are stored in site_content_overrides (migration 006). Keep siteTextDefaults.ts in sync with the backend registry; a backend test enforces it.

