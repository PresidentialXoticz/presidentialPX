import assert from "node:assert/strict";
import test from "node:test";
import {
  getImmediateFinancialAttention,
  isAlwaysAlertSender,
  isBulkMail,
  isQuietAlertSender,
} from "./email-attention.js";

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
  assert.match(
    getImmediateFinancialAttention({
      from: "buyer@example.com",
      subject: "Quote for 50 hoodies",
      text: "Can you send a quote for 50 hoodies with a front print?",
    }) ?? "",
    /financial matter/,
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

test("does not flag store promotions that only mention prices or sales", () => {
  assert.equal(
    getImmediateFinancialAttention({
      subject: "Up to 65% off Flash Deals",
      text: "Shop now. Prices from $9.99. This offer ends Sunday.",
    }),
    null,
  );
  assert.equal(
    getImmediateFinancialAttention({
      from: "michaels@emdeals.michaels.com",
      subject: "Your invoice-ready custom frame quote",
      text: "Get a quote today.",
    }),
    null,
  );
});

test("recognizes quiet and always-alert senders by domain", () => {
  assert.equal(isQuietAlertSender("dan@tldrnewsletter.com"), true);
  assert.equal(isQuietAlertSender("remind@notice.alibaba.com"), true);
  assert.equal(isQuietAlertSender("customer@gmail.com"), false);
  assert.equal(isQuietAlertSender("someone@notmichaels.com"), false);
  assert.equal(isAlwaysAlertSender("donotreply@innago.com"), true);
  assert.equal(isAlwaysAlertSender("support@talech.com"), true);
});

test("treats promotions, mailing lists and unsubscribe headers as bulk mail", () => {
  assert.equal(isBulkMail({ from: "deals@store.example", labelIds: ["INBOX", "CATEGORY_PROMOTIONS"] }), true);
  assert.equal(isBulkMail({ from: "news@site.example", headers: { "list-unsubscribe": "<mailto:x@site.example>" } }), true);
  assert.equal(isBulkMail({ from: "news@site.example", headers: { Precedence: "bulk" } }), true);
  assert.equal(isBulkMail({ from: "customer@gmail.com", labelIds: ["INBOX", "CATEGORY_PERSONAL"] }), false);
  assert.equal(
    isBulkMail({ from: "donotreply@innago.com", labelIds: ["INBOX", "CATEGORY_UPDATES"], headers: { "List-Unsubscribe": "<x>" } }),
    false,
  );
});
