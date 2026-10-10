import assert from "node:assert/strict";
import test from "node:test";
import { proposeSiteTextChanges } from "./site-content.js";
import { cleanAltText, detectImageType } from "./site-images.js";

test("detects real image formats and rejects disguised files", () => {
  assert.equal(detectImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))?.contentType, "image/png");
  assert.equal(detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))?.contentType, "image/jpeg");
  assert.equal(detectImageType(Buffer.from("RIFF1234WEBPVP8 ", "ascii"))?.contentType, "image/webp");
  assert.equal(detectImageType(Buffer.from("<svg onload=alert(1)>")), null);
  assert.equal(detectImageType(Buffer.from("GIF89a")), null);
});

test("cleans photo captions", () => {
  assert.equal(cleanAltText("  Fall \u0007 hoodie \n run "), "Fall hoodie run");
  assert.equal(cleanAltText(42), "");
  assert.equal(cleanAltText("x".repeat(300)).length, 120);
});

test("only allows the assistant to remove photos that exist", async () => {
  const known = "11111111-1111-4111-8111-111111111111";
  const client = {
    messages: {
      create: async () => ({
        content: [{
          type: "tool_use", id: "t", name: "propose_site_text_changes",
          input: { message: "Removed it.", changes: [], removeImageIds: [known, "22222222-2222-4222-8222-222222222222"] },
        }],
      }),
    },
  };
  const result = await proposeSiteTextChanges({
    client: client as never,
    model: "m",
    prompt: "remove the hoodie photo",
    currentValues: {},
    images: [{ id: known, slot: "gallery", alt: "Hoodie" }],
  });
  assert.deepEqual(result.removeImageIds, [known]);
});
