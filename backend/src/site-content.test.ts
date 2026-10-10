import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { proposeSiteTextChanges, siteTextFields, validateSiteTextChanges } from "./site-content.js";

test("storefront fallback text matches the backend registry", () => {
  const frontend = readFileSync(new URL("../../siteTextDefaults.ts", import.meta.url), "utf8");
  for (const field of siteTextFields) {
    assert.ok(
      frontend.includes(`${JSON.stringify(field.key)}: ${JSON.stringify(field.defaultValue)}`),
      `${field.key} is missing or different in siteTextDefaults.ts`,
    );
  }
});

test("rejects unknown fields, empty text, and text that is too long", () => {
  const { valid, errors } = validateSiteTextChanges([
    { key: "hero.title", value: "  Spring   Sale \u0007 " },
    { key: "nope.field", value: "x" },
    { key: "hero.primaryButton", value: "   " },
    { key: "hero.footnote", value: "x".repeat(61) },
  ]);
  assert.deepEqual(valid, [{ key: "hero.title", value: "Spring Sale" }]);
  assert.equal(errors.length, 3);
});

test("keeps only valid, actual changes from the assistant", async () => {
  let request: { tool_choice?: unknown } | undefined;
  const client = {
    messages: {
      create: async (params: { tool_choice?: unknown }) => {
        request = params;
        return {
          content: [{
            type: "tool_use",
            id: "t1",
            name: "propose_site_text_changes",
            input: {
              message: "Updated the headline.",
              changes: [
                { key: "hero.title", value: "Spring Sale Is Here" },
                { key: "hero.footnote", value: "LIVE LUXURIOUS" },
                { key: "not.real", value: "x" },
              ],
            },
          }],
        };
      },
    },
  };
  const result = await proposeSiteTextChanges({
    client: client as never,
    model: "test-model",
    prompt: "Say spring sale",
    currentValues: {},
  });
  assert.deepEqual(result.changes, [{ key: "hero.title", value: "Spring Sale Is Here" }]);
  assert.equal(result.errors.length, 1);
  assert.deepEqual(request?.tool_choice, { type: "tool", name: "propose_site_text_changes" });
});

test("returns no changes when the assistant gives unusable output", async () => {
  const client = { messages: { create: async () => ({ content: [] }) } };
  const result = await proposeSiteTextChanges({
    client: client as never, model: "m", prompt: "anything", currentValues: {},
  });
  assert.deepEqual(result.changes, []);
});
