import assert from "node:assert/strict";
import { test } from "node:test";
import { customerFeedbackSchema, formatFeedbackAlert } from "./customer-feedback.js";

const valid = {
  orderNumber: "px-2026-0001",
  products: ["T-shirt", "Hoodie"],
  overallRating: 5,
  qualityRating: 4,
  fit: "True to size",
  loveMost: "The gold print is sharp.",
  improve: "Faster shipping.",
  shopAgain: "Yes",
  name: "Taylor Customer",
  email: "taylor@example.com",
  phone: "916-555-0100",
  earlyAccess: true,
  sharePermission: false,
};

test("accepts complete feedback and normalizes the order number", () => {
  const result = customerFeedbackSchema.safeParse(valid);
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.orderNumber, "PX-2026-0001");
    assert.equal(result.data.otherProduct, "");
  }
});

test("rejects missing or invalid required answers", () => {
  assert.equal(customerFeedbackSchema.safeParse({ ...valid, orderNumber: "2026-1" }).success, false);
  assert.equal(customerFeedbackSchema.safeParse({ ...valid, products: [] }).success, false);
  assert.equal(customerFeedbackSchema.safeParse({ ...valid, overallRating: 6 }).success, false);
  assert.equal(customerFeedbackSchema.safeParse({ ...valid, qualityRating: 0 }).success, false);
  assert.equal(customerFeedbackSchema.safeParse({ ...valid, fit: "Perfect" }).success, false);
  assert.equal(customerFeedbackSchema.safeParse({ ...valid, phone: "555-0100" }).success, false);
  assert.equal(customerFeedbackSchema.safeParse({ ...valid, phone: "+1 (916) 555-0100" }).success, true);
  assert.equal(customerFeedbackSchema.safeParse({ ...valid, email: "not-an-email" }).success, false);
  assert.equal(customerFeedbackSchema.safeParse({ ...valid, extra: "unexpected" }).success, false);
});

test("treats phone and improvement notes as optional", () => {
  const { phone: _phone, improve: _improve, ...minimal } = valid;
  const result = customerFeedbackSchema.safeParse(minimal);
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.phone, "");
    assert.equal(result.data.improve, "");
    const alert = formatFeedbackAlert("feedback-456", result.data);
    assert.match(alert.text, /Phone: Not provided/);
    assert.match(alert.text, /What we could improve:\n\(left blank\)/);
  }
  assert.equal(customerFeedbackSchema.safeParse({ ...valid, phone: "", improve: "" }).success, true);
});

test("requires a description when Other is chosen", () => {
  assert.equal(customerFeedbackSchema.safeParse({ ...valid, products: ["Other"] }).success, false);
  assert.equal(
    customerFeedbackSchema.safeParse({ ...valid, products: ["Other"], otherProduct: "Tote bag" }).success,
    true,
  );
});

test("formats the owner alert with every answer", () => {
  const parsed = customerFeedbackSchema.parse({ ...valid, products: ["Other"], otherProduct: "Tote bag" });
  const alert = formatFeedbackAlert("feedback-123", parsed);
  assert.match(alert.subject, /5\/5 from Taylor Customer \(PX-2026-0001\)/);
  assert.match(alert.text, /Purchased: Other: Tote bag/);
  assert.match(alert.text, /Quality rating: ★★★★☆ \(4\/5\)/);
  assert.match(alert.text, /Early-access emails: Yes/);
  assert.match(alert.text, /Feedback ID: feedback-123/);
});
