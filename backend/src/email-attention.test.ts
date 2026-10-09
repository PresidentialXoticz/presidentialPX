import assert from "node:assert/strict";
import test from "node:test";
import { getImmediateFinancialAttention } from "./email-attention.js";

test("flags financial subjects and financial commitments for immediate owner attention", () => {
  assert.match(
    getImmediateFinancialAttention({
      subject: "Partnership proposal",
      text: "We would like to discuss investment terms.",
    }) ?? "",
    /financial matter/,
  );
  assert.match(
    getImmediateFinancialAttention({
      subject: "Invoice overdue",
      text: "Please confirm when payment will be made.",
    }) ?? "",
    /review immediately/,
  );
});

test("does not immediately flag ordinary apparel questions", () => {
  assert.equal(
    getImmediateFinancialAttention({
      subject: "Shirt size question",
      text: "Do you carry a medium in blue?",
    }),
    null,
  );
});
