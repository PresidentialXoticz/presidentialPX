import { z } from "zod";

export const websiteAnalyticsRetentionDays = 90;

const analyticsPages = ["home", "services", "about", "creed", "order", "feedback"] as const;
const analyticsActions = [
  "top",
  "benefits",
  "collection",
  "closing",
  "services",
  "about",
  "creed",
  "order",
  "hero_order",
  "services_order",
  "form",
  "feedback",
] as const;

const hostnamePattern = /^(?=.{1,253}$)[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?(?:\.[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?)*$/i;

export const websiteAnalyticsEventSchema = z.object({
  eventId: z.string().uuid(),
  sessionId: z.string().uuid(),
  eventType: z.enum(["page_view", "navigation", "cta_click", "form_start", "inquiry_submit"]),
  page: z.enum(analyticsPages),
  action: z.enum(analyticsActions).optional(),
  referrerHost: z.string().max(253).regex(hostnamePattern).nullable().optional(),
}).strict();

export type WebsiteAnalyticsEvent = z.infer<typeof websiteAnalyticsEventSchema>;
