# Presidential Xoticz Forms and Order Workflow

Source: `PX_Forms_PREVIEW_v2.pdf`, 7-page preview.

## Purpose

This document defines the digital fields and workflow needed to implement Presidential Xoticz order, approval, invoice, packing, and thank-you forms.

The system should support:

- Quote and order intake
- Written proof approval
- Invoice and payment tracking
- Packing and shipment tracking
- Customer thank-you and care materials
- Consistent Presidential Xoticz order numbering

## Business information shared by every form

Use this exact public and invoice information unless a later document updates it:

- Presidential Xoticz, LLC
- 1501 El Camino Avenue, Ste. #201
- Sacramento, California 95815
- 916-202-6916
- presidentialxoticz@gmail.com
- presidentialxoticz.com

Footer text: **LIVE LUXURIOUS**

## Document color and typography

- Primary dark: black/onyx
- Primary accent: muted gold
- Light backgrounds: Ivory Cream or white
- Document headings: Noto Serif CJK SC Bold or the approved Noto Serif SC family
- Supporting fields and notes: Lora
- All brand names and headings should follow the locked spelling and capitalization rules

## Order numbering

The root order number format is:

`PX-2026-<sequence>`

Examples:

- Quote: `PX-2026-0007`
- Proof: `PX-2026-0007-R1`
- Invoice: `PX-2026-0007`
- Packing slip: `PX-2026-0007`
- Thank-you card: `PX-2026-0007`

Rules:

- Create the base order number from the quote and preserve it throughout the order.
- Increment proof revisions with `-R1`, `-R2`, and onward.
- Never reuse or skip an order number.
- Reset the sequence on January 1.
- Record every numbering event in the order log.

## 1. Quote and Order Form

### Header fields

- Quote date
- Quote valid through
- Date needed by
- Event or occasion
- Prepared by
- Order number

### Customer information

- Full name
- Business or organization
- Phone
- Email
- Billing address
- Shipping address
- Delivery method
  - Pickup
  - Local delivery
  - Shipping carrier
- Shipping service
  - Standard
  - 7–14 days
  - Rush 5 business days, +25%
  - Rush 2 business days, +50%

### Apparel table

Each row should capture:

- Garment and style
- Color
- Print placement
- Quantity
- Extra-small through 4XL quantities
- Unit type
- Unit price
- Line total

The preview includes XS through 5XL; the agreed online and business rule charges $3 for 2XL and $5 for 3XL and larger.

Recommended size fields:

- XS
- S
- M
- L
- XL
- 2XL
- 3XL
- 4XL
- 5XL

Notes:

- Sizes count quantity for each line item.
- Extended-size charges apply per piece.
- Print placements should include front, back, sleeve, pocket, or other approved locations.

### Drinkware table

Capture:

- Item
- Color or finish
- Design and placement
- Quantity
- Unit price
- Line total

Include the care notice:

> Hand wash only. Not dishwasher or microwave safe.

### Artwork

Select one:

- Customer-supplied artwork
- Presidential Xoticz creates the design
- Existing Presidential Xoticz design
- Artwork received

Store notes for:

- File or spell text
- Placement
- Colors
- Sizes
- Desired print dimensions
- Special instructions

### Rights confirmation

Require an acknowledgment that the customer owns or has permission to use:

- Artwork
- Logos
- Names
- Photos
- Any likeness or trademarked material

Decline copyrighted characters or materials for which rights cannot be demonstrated.

### Payment fields

- Cash
- Check or debit card
- Zelle
- Deposit paid
- Deposit balance
- Paid in full date

Pricing summary:

- Apparel subtotal
- Drinkware subtotal
- Apparel subtotal
- Bulk savings
- Rush fee
- Taxable subtotal
- Sales tax
- Shipping or delivery
- Total
- Deposit required
- Balance due

### Terms and conditions

The form must display the final approved terms:

1. Quotes valid for 14 days.
2. Proof approval is required before production.
3. No pressing before payment or deposit.
4. The standard turnaround is 7–14 days after payment.
5. Delivery or pickup timing depends on the approved schedule.
6. Size and color choices are confirmed by the customer.
7. Artwork, text, logos, and names must be authorized.
8. Limited prints and made-to-order work are final after approval.
9. Shipping and restocking rules apply to the final agreement.
10. Sales tax follows California or destination requirements.

Include a customer signature, printed name, and date.

## 2. Proof Approval

Fields:

- Customer name
- Phone or email
- Proof version
- Date sent
- Order number

### Proof layout

- Large proof image
- Garment
- Item or code
- Placement
- Print size in inches
- Ink and design colors
- Exact text and spelling

### Approval checkboxes

- Design and artwork are correct
- Placement and print size are correct
- Colors are correct
- Spelling and numbers are correct

### Decision

- Approved
- Approved with changes
- Not approved
- Changes requested

Capture:

- Customer signature
- Printed name
- Date
- Written change notes

Approval must be the saved source of truth for production.

## 3. Invoice

### Header fields

- Invoice date
- Due date
- Approval date
- Ready or ship date
- Order number

### Bill to and ship to

Bill-to fields:

- Name or business
- Address
- Phone
- Email

Ship-to fields:

- Name
- Address
- Delivery method
- Tracking number

### Invoice items

Description should include:

- Item
- Color
- Design
- Placement
- Sizes
- Quantity
- Unit price
- Line total

### Payment summary

- Subtotal
- Bulk savings
- Rush fee
- Taxable subtotal
- Sales tax
- Shipping or delivery
- Total
- Less deposit received
- Less payments received
- Balance due

Payment methods:

- Cash
- Check or debit card
- Zelle

Include payment reference or last four digits where required.

## 4. Packing Slip

Fields:

- Order date
- Packed date
- Ship or pickup date
- Box number
- Box total
- Order number

### Ship to

- Name or business
- Address
- Phone
- Email
- Method
- Carrier
- Tracking number
- Package weight
- Number of boxes

### Contents table

- Item description
- Color
- Size
- Ordered quantity
- Shipped quantity
- Back-order quantity

Also include:

- Packed by
- Checked by
- Received by
- Signature
- Notes and special instructions

## 5. Thank-you Card

The card should include:

- Presidential Xoticz wordmark
- Gorilla or P-leaf brand artwork
- “Thank you”
- Order number
- A concise care message
- Apparel care instructions
- Drinkware hand-wash warning
- Website and email contact information

Front and back must remain 5 by 7 inches at final print size.

## 6. Care Card

Actual finished size: 3.5 by 2 inches.

Include:

- Apparel and drinkware care sections
- Gold-on-black or Ivory Cream brand treatments
- Website and email contact information
- Customer order number
- Hand-wash warning

## 7. Customer and Order Log

Example fields:

| Field | Example |
|---|---|
| Order number | `PX-2026-0007` |
| Quote date | `11/20/2026` |
| Customer | Customer name |
| Items | Tee, 2 quantities, hoodie, 1 quantity |
| Proof | `R1` |
| Status | Approved / pending / paid |
| Deposit | Amount received |
| Balance | Amount remaining |
| Shipping | Tracking number |

Status values should include:

- Draft
- Proof pending
- Proof approved
- Invoiced
- Deposit received
- Ready for production
- In production
- Quality check
- Ready for pickup
- Shipped
- Delivered
- Follow-up completed

## Digital implementation priorities

1. Create the order and customer models.
2. Generate a unique order number.
3. Store proof revisions and written approvals.
4. Add quote, subtotal, tax, shipping, discounts, deposit, and balance calculations.
5. Connect invoice payment state to the order.
6. Generate printable packing slips.
7. Add shipment and tracking fields.
8. Store and render care-card data.
9. Create PDFs or print-ready exports.
10. Verify all names, contact details, prices, and terms before deployment.
