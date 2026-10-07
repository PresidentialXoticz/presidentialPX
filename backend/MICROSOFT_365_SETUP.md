# Microsoft 365 inbound email setup

The worker can poll a Microsoft 365 inbox through Microsoft Graph and queue incoming messages for reply drafting. It checks about once per minute. Generated replies remain pending human review; this integration does not send replies automatically and does not change domain MX records.

## Microsoft Entra app registration

1. In the Microsoft Entra admin center, create an app registration for this backend.
2. Record its **Directory (tenant) ID** and **Application (client) ID**.
3. Create a client secret, copy its value once, and store it only in Railway. Track its expiration so it can be rotated.
4. Under **API permissions**, add Microsoft Graph **Application** permission `Mail.Read` and grant tenant admin consent.
5. Restrict the application to the intended mailbox using Exchange Online application RBAC or the tenant's approved application access policy. Do not grant broad mailbox access unless the administrator explicitly approves it.

## Railway worker variables

Set these variables on the `thorough-presence` worker in the production environment:

- `MS365_TENANT_ID`: Entra Directory (tenant) ID
- `MS365_CLIENT_ID`: Entra Application (client) ID
- `MS365_CLIENT_SECRET`: secret value (never paste it into chat or commit it)
- `MS365_INBOX_ADDRESS`: the mailbox to monitor, for example `orders@presidentialxoticz.com`

Configure all four variables together. Railway will redeploy the worker. Check its deployment logs for successful Microsoft 365 inbox sync messages. No webhook URL, Postmark account, DNS change, or MX change is needed.

The first sync establishes a checkpoint and only considers messages received after polling was enabled. Later syncs use the Microsoft Graph delta checkpoint and deduplicate messages before they reach the existing draft worker.

## Review and test

After the worker is active and a mailbox is configured, send a synthetic test message to that mailbox. Confirm it is received in Microsoft 365 and then verify a pending draft appears in the backend's authenticated reply-review workflow. Do not test using a real customer's message, and do not approve/send a reply as part of setup.
