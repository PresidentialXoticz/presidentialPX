# Presidential Xoticz Website Implementation

This is the website-facing implementation brief derived from the Presidential Xoticz Brand Bible, Business DNA, and `PX_Forms_PREVIEW_v2.pdf`.

It describes intended website behavior. It does not claim that invoice generation, order numbering, payment processing, proof approval, shipment tracking, or printable PDFs are already implemented.

## Current website boundary

The website is a marketing and order-inquiry site, not a checkout store. Customers submit a request for follow-up; they do not pay online or receive an automatically approved quote. The existing order form posts an inquiry to the backend. Preserve this distinction until payment and quote workflows are deliberately implemented.

## Owner website analytics

The site now offers optional, first-party analytics. The visitor must accept the privacy prompt before any analytics event is sent; decline and withdrawal are available from the footer's **Privacy choices** control. The owner dashboard is available at `/#admin`, under **Website analytics**, using the existing `ADMIN_API_TOKEN`.

The analytics allowlist measures page views, navigation and call-to-action selections, order-form starts, confirmed inquiry submissions, browser-tab sessions, and the referring domain. It does not record names, email addresses, phone numbers, form content, uploads, full URLs, or IP addresses in analytics event rows. The browser session identifier is temporary and stored in `sessionStorage`; events are deleted after 90 days. The dashboard summarizes periods of 7, 30, or 90 days.

Production setup requires the website origin in `API_CORS_ALLOWED_ORIGINS`, a working `EXPO_PUBLIC_BACKEND_URL`, and database migration `010_website_analytics.sql`. The public website must be reachable over HTTPS for the consent and event flow to work as intended. Confirm that the public privacy page accurately identifies the actual hosting, storage, email, and AI providers before launch.

## Brand and content requirements

- Business name: **Presidential Xoticz, LLC**
- Website wordmark: **Presidential Xoticz**
- Headline: **Custom Clothing & Printing, Made for You.**
- Tagline: **LIVE LUXURIOUS**
- Voice: confident, calm, polished, concise
- Services: custom apparel, DTF printing, drinkware, and bulk orders
- Use only substantiated service, durability, and timing claims.
- Do not use exclamation-heavy copy, hype slang, real luxury brand names, unlicensed fonts, copyrighted characters, or real product logos.

### Price copy

Present prices as starting points, not final quotes:

- Custom tees starting at `$35`
- Hoodies starting at `$65`
- Final quote after review of the design, garment, quantity, and proof

Do not advertise “as low as,” “only,” or an unconfirmed delivery date.

### Theme

Use the Brand Implementation document as the design-token source. Deep background is Presidential Night `#10171F`; use Ivory Cream for readable text, with the approved gold tones for accents. Purple and gold belongs to a collection, not the global site theme. Validate sampled colors and fonts against the deployed stylesheet before treating them as confirmed.

## Recommended site surfaces

### Homepage

1. Lead with the custom clothing and printing headline.
2. Explain apparel, DTF printing, drinkware, and bulk-order options.
3. Use a primary action to start a custom-order inquiry.
4. Present starting prices and standard turnaround without implying an instant checkout.
5. Show available brand artwork and explain the custom-printing and label offerings distinctly.
6. Include a secondary brand/story path for visitors interested in the Presidential Xoticz label.

### Services and FAQ

- Describe DTF printing accurately; do not advertise DTG.
- Explain the difference between custom printing and limited label designs.
- Explain that customers receive a proof and must approve it before production.
- State the standard 7–14-day window as beginning after payment, not after the inquiry.
- Explain rush availability and that the schedule must be confirmed before a rush date is promised.
- Describe inclusive fit and print durability only to the extent supported by actual products and testing.

### Custom-order inquiry

Keep the current form as an inquiry until quote, invoice, and payment capabilities are introduced. Collect enough information to prepare a quote:

- Name, email, phone, and business or organization when applicable
- Garment/item, color, size breakdown, quantity, and print placement
- Needed-by date and event or occasion
- Artwork upload and design notes
- Whether the customer supplies artwork or requests design help
- Delivery preference: pickup, local delivery, or shipping
- How the customer heard about Presidential Xoticz
- Rights confirmation for uploaded artwork

Keep artwork upload validation aligned with the backend's accepted file types and size limit. Do not promise that submission itself reserves a production slot.

After submission, confirm that the inquiry was received and explain that the owner will follow up with a proof and quote. Do not display a success state if the backend did not confirm receipt.

### Privacy and artwork rights

- Link to a complete, published privacy policy that accurately names the actual hosting and storage providers, use, access, retention/deletion, contact, and applicable customer rights.
- Tell customers not to upload payment credentials, passwords, government IDs, or unrelated sensitive data.
- Require the customer to confirm that they own or are authorized to use submitted artwork.
- Provide a clear contact route for questions about an upload or deletion request.

### Footer and contact details

Use the document-provided business details consistently:

- Presidential Xoticz, LLC
- 1501 El Camino Avenue, Ste. #201
- Sacramento, California 95815
- 916-202-6916
- presidentialxoticz@gmail.com
- presidentialxoticz.com

Confirm these details with the owner before publishing. The footer should include the privacy policy and applicable terms.

## Target order lifecycle

The target business workflow is:

`Inquiry → owner review → proof → written approval → invoice → payment/deposit → production → quality check → delivery → follow-up`

Rules:

- A quote is not final until the proof and totals are approved.
- Do not begin production before the required payment or deposit.
- Bulk orders require a 50% deposit; the balance is due before delivery.
- Standard production is 7–14 days from payment.
- Rush service requires schedule confirmation and the corresponding rush fee.
- Do not imply that the website currently accepts payment unless payment integration is added and tested.

## Planned implementation phases

### Phase 1: Brand and content

- Review current homepage, service, story, and FAQ copy against the brand voice.
- Update prices to starting-price language.
- Add the proof-approval and payment-before-production explanations.
- Add source attribution to the inquiry form.
- Verify public contact information and privacy links.
- Confirm actual fonts, colors, imagery, and rights to use supplied artwork.

### Phase 2: Inquiry data and owner workflow

- Add structured fields for item lines and size quantities.
- Record need-by date, delivery method, rush request, and source attribution.
- Persist customer artwork authorization with the inquiry.
- Add owner-visible status tracking, without treating inquiry as a paid order.
- Keep order status and internal notes inaccessible to public visitors.

### Phase 3: Quotes, proofs, and documents

- Introduce quote/order records distinct from raw inquiries.
- Generate a unique root order number in the backend.
- Store proof revisions and written approvals.
- Generate invoices and packing slips from persisted order data.
- Track deposits, balances, shipment details, and follow-up.
- Generate thank-you and care-card print files.

Do not rely on browser-generated sequence numbers; the backend must be the authoritative source to avoid collisions and reused identifiers.

### Phase 4: Payment and production status

- Integrate a selected payment provider only after owner approval.
- Record payment-provider references securely; never store raw card details.
- Gate production status on successful required payment.
- Provide the owner with a reconciliation and exception path for failed, partial, or refunded payments.

## Accessibility and responsive behavior

- Preserve keyboard navigation and visible focus indicators.
- Associate every form input with a visible label.
- Announce validation and submission outcomes accessibly.
- Keep text, buttons, and focus states legible against dark and gold surfaces.
- Support phone-sized screens, desktop layouts, and zoom without horizontal overflow.
- Do not use color as the only indication of order status or validation state.

## Validation checklist

- [ ] Homepage and service copy follow the brand voice and approved spelling.
- [ ] Prices are clearly marked as starting prices.
- [ ] Standard turnaround starts after payment and is not stated as a guarantee.
- [ ] Form captures enough information to quote an order.
- [ ] Artwork upload restrictions match the backend.
- [ ] Artwork rights acknowledgment is present and persisted.
- [ ] Inquiry source attribution is available to the owner.
- [ ] Backend failures show an explicit error and do not appear as successful submissions.
- [ ] Customer receives no payment or production confirmation before the corresponding event.
- [ ] Privacy policy reflects actual providers and practices.
- [ ] Contact information is verified.
- [ ] Desktop and mobile form flows are tested with synthetic data.
- [ ] Keyboard and screen-reader form paths are tested.

## Decisions required before quote/payment implementation

- Confirm the document-provided contact and mailing details.
- Confirm exact blank styles, suppliers, and which price tier applies to each.
- Confirm the tax calculation and jurisdictions used for displayed invoices.
- Choose whether customers receive a formal web quote or continue through owner follow-up.
- Select payment provider and confirm deposit, refund, and reconciliation policy.
- Confirm whether order numbers use a calendar-year sequence and how existing inquiries map to order numbers.
- Confirm shipping, pickup, local delivery, and returns terms.
- Confirm retention and deletion timelines for uploaded design files.
