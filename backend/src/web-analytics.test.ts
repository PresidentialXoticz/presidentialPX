import assert from "node:assert/strict";
import test from "node:test";
import { websiteAnalyticsEventSchema, websiteAnalyticsRetentionDays } from "./web-analytics.js";

const validEvent = {
  eventId: "149d4397-11cb-4d18-beb2-3a0963628ffc",
  sessionId: "2e8fa6d4-416f-4711-b8d6-9aa4a5e5e5f5",
  eventType: "page_view",
  page: "home",
} as const;

test("accepts allowlisted anonymous website events", () => {
  const parsed = websiteAnalyticsEventSchema.parse({
    ...validEvent,
    eventType: "navigation",
    page: "services",
    action: "services",
    referrerHost: "www.example.com",
  });
  assert.equal(parsed.referrerHost, "www.example.com");
});

test("rejects event types, pages, actions, and properties outside the allowlist", () => {
  assert.equal(websiteAnalyticsEventSchema.safeParse({ ...validEvent, eventType: "scroll" }).success, false);
  assert.equal(websiteAnalyticsEventSchema.safeParse({ ...validEvent, page: "private-profile" }).success, false);
  assert.equal(websiteAnalyticsEventSchema.safeParse({ ...validEvent, action: "customer@example.com" }).success, false);
  assert.equal(websiteAnalyticsEventSchema.safeParse({ ...validEvent, url: "https://example.com/?email=customer@example.com" }).success, false);
  assert.equal(websiteAnalyticsEventSchema.safeParse({ ...validEvent, referrerHost: "https://example.com/path" }).success, false);
});

test("limits the analytics retention policy to 90 days", () => {
  assert.equal(websiteAnalyticsRetentionDays, 90);
});
