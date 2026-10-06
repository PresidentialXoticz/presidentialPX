# Reply-drafting agent tools

The inbound-email worker gives Claude two read-only tools while drafting a reply:

- `get_approved_business_information` returns enabled facts from `business_context`. Configure `BUSINESS_CONTEXT_DATABASE_URL` with a database role that has only `SELECT` access to that table. If no read-only URL is configured, the tool reports that no approved facts are available.
- `lookup_customer_inquiries` takes no arguments and searches only for inquiries whose customer email matches the current inbound sender. It returns at most five recent summaries containing the inquiry ID, received time, requested item details, quantity, and rush preference. It does not return contact details, free-text notes, or design files.

Inquiry records are requests, not confirmed orders. They do not establish quote, payment, production, or delivery status. Incoming email and all tool results are treated as untrusted data. The backend validates tool inputs and executes only the named read-only queries; the model cannot select another customer's email or run arbitrary SQL or code. Tool calls are limited per draft.

The agent only creates a proposed reply draft. A human must review it, and sending remains a separate authenticated action. If adding a tool, keep its input narrow, validate it before execution, return only the minimum required data, and do not expose payment, approval, send, or other state-changing actions to the drafting model.
