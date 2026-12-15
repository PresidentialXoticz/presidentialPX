import type { InboundEmail } from "./inbound-email.js";

// Strong money signals only. Broad words such as "price", "offer", "sale" or a bare
// dollar amount appear in nearly every store promotion, so they no longer count.
const financialSignals =
  /\b(?:invoices?|billing statement|past due|balance due|overdue|payment (?:terms|due|request|reminder|confirmation)|confirm (?:when )?payment|payment will be made|refund request|chargeback|dispute|quote|quotation|estimate request|proposal|investment|investor|funding|loan|wire transfer|bank transfer|purchase order|commission|contract|sponsorship|deposit|net\s?30)\b/i;

// Senders whose mail never needs an owner alert: newsletters, store promotions,
// marketplace notices and webinar marketing (reviewed Dec 2026).
export const quietAlertDomains = [
  "tldrnewsletter.com",
  "dupple.com",
  "email.claude.com",
  "michaels.com",
  "michaelscustomframing.com",
  "rainbowshops.com",
  "em.walmart.com",
  "info.epson.com",
  "e.avis.com",
  "e.budget.com",
  "kittl.com",
  "email.etsy.com",
  "email.shop.app",
  "mail.squarespace.com",
  "notice.alibaba.com",
  "service.alibaba.com",
  "mastermind.com",
] as const;

// Business senders whose mail should always reach the owner: the building's invoice
// portal and the card processor.
export const alwaysAlertDomains = ["innago.com", "talech.com"] as const;

const senderDomain = (address: string): string =>
  (address.split("@").pop() ?? "").trim().toLowerCase();

const matchesDomain = (address: string, domains: readonly string[]): boolean => {
  const domain = senderDomain(address);
  return Boolean(domain) && domains.some((listed) => domain === listed || domain.endsWith(`.${listed}`));
};

export const isQuietAlertSender = (from: string): boolean => matchesDomain(from, quietAlertDomains);

export const isAlwaysAlertSender = (from: string): boolean => matchesDomain(from, alwaysAlertDomains);

// Bulk mail (Gmail Promotions or Social tab, mailing lists, anything with an unsubscribe
// header) is not business correspondence, unless it comes from an always-alert sender.
export const isBulkMail = ({
  from,
  labelIds = [],
  headers = {},
}: {
  from: string;
  labelIds?: readonly string[];
  headers?: Record<string, string | undefined>;
}): boolean => {
  if (isAlwaysAlertSender(from)) return false;
  if (labelIds.includes("CATEGORY_PROMOTIONS") || labelIds.includes("CATEGORY_SOCIAL")) return true;
  const header = (name: string) =>
    Object.entries(headers).find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1];
  if (header("List-Unsubscribe") || header("List-Id")) return true;
  return /^(?:bulk|list|junk)$/i.test(header("Precedence")?.trim() ?? "");
};

export const getImmediateFinancialAttention = (
  email: Pick<InboundEmail, "subject" | "text"> & Partial<Pick<InboundEmail, "from">>,
): string | null => {
  if (email.from && isQuietAlertSender(email.from)) return null;
  return financialSignals.test(`${email.subject}\n${email.text}`)
    ? "Possible pricing, payment, contract, or other financial matter; review immediately."
    : null;
};
