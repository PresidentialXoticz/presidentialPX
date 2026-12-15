import { z } from "zod";

export const feedbackProducts = [
  "T-shirt",
  "Hoodie",
  "Sweatsuit set",
  "Sweatpants",
  "Drinkware",
  "Other",
] as const;

export const feedbackFitOptions = ["Runs small", "True to size", "Runs large"] as const;
export const feedbackShopAgainOptions = ["Yes", "Maybe", "No"] as const;

// Accepts US numbers typed with or without a leading 1 and any spacing or punctuation.
export const tenDigitPhone = (value: string) => value.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "").length === 10;

const rating = z.coerce.number().int().min(1).max(5);

export const customerFeedbackSchema = z.object({
  orderNumber: z.string().trim().toUpperCase().regex(
    /^PX-\d{4}-\d{4,6}$/,
    "Enter an order number like PX-2026-0001",
  ),
  products: z.array(z.enum(feedbackProducts)).min(1).max(feedbackProducts.length)
    .transform((items) => [...new Set(items)]),
  otherProduct: z.string().trim().max(120).default(""),
  overallRating: rating,
  qualityRating: rating,
  fit: z.enum(feedbackFitOptions),
  loveMost: z.string().trim().min(2).max(2000),
  improve: z.string().trim().max(2000).default(""),
  shopAgain: z.enum(feedbackShopAgainOptions),
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().max(25).default("").refine(
    (value) => value === "" || (/^[+()\d .-]{10,25}$/.test(value) && tenDigitPhone(value)),
    "Enter a 10-digit phone number",
  ),
  earlyAccess: z.boolean().default(false),
  sharePermission: z.boolean().default(false),
}).strict().superRefine((value, context) => {
  if (value.products.includes("Other") && !value.otherProduct) {
    context.addIssue({
      code: "custom",
      path: ["otherProduct"],
      message: "Tell us what else you purchased",
    });
  }
});

export type CustomerFeedback = z.infer<typeof customerFeedbackSchema>;

const stars = (value: number) => `${"★".repeat(value)}${"☆".repeat(5 - value)} (${value}/5)`;

export const formatFeedbackAlert = (feedbackId: string, feedback: CustomerFeedback) => {
  const products = feedback.products
    .map((item) => (item === "Other" ? `Other: ${feedback.otherProduct}` : item))
    .join(", ");
  const subject = `New customer feedback: ${feedback.overallRating}/5 from ${feedback.name} (${feedback.orderNumber})`;
  const text = [
    "New customer feedback was received from the website.",
    "",
    `Order number: ${feedback.orderNumber}`,
    `Purchased: ${products}`,
    `Overall rating: ${stars(feedback.overallRating)}`,
    `Quality rating: ${stars(feedback.qualityRating)}`,
    `Fit: ${feedback.fit}`,
    `Would shop again: ${feedback.shopAgain}`,
    "",
    "What they love most:",
    feedback.loveMost,
    "",
    "What we could improve:",
    feedback.improve || "(left blank)",
    "",
    `Name: ${feedback.name}`,
    `Email: ${feedback.email}`,
    `Phone: ${feedback.phone || "Not provided"}`,
    `Early-access emails: ${feedback.earlyAccess ? "Yes" : "No"}`,
    `May share comments (first name only): ${feedback.sharePermission ? "Yes" : "No"}`,
    "",
    `Feedback ID: ${feedbackId}`,
  ].join("\n");
  return { subject, text };
};
