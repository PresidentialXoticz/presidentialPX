import type { InboundEmail } from "./inbound-email.js";

const financialSignals =
  /\b(?:invoice|billing|bill|payment|pay(?:ment)? link|charge|refund|chargeback|dispute|price|pricing|quote|quotation|proposal|investment|investor|financ(?:e|ial|ing)|funding|loan|wire transfer|bank transfer|purchase order|commission|contract|sponsorship|sponsor|offer|deposit|balance due|past due|payment terms|net\s?30|budget|revenue|profit|capital|payout|transaction)\b|\$\s?\d|\b\d[\d,]*(?:\.\d{1,2})?\s?(?:usd|dollars?)\b/i;

export const getImmediateFinancialAttention = (
  email: Pick<InboundEmail, "subject" | "text">,
): string | null => financialSignals.test(`${email.subject}\n${email.text}`)
  ? "Possible pricing, payment, contract, or other financial matter; review immediately."
  : null;
