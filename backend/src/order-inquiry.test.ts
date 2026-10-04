import assert from "node:assert/strict";
import { test } from "node:test";
import { orderInquirySchema, validateDesignUpload } from "./order-inquiry.js";

test("validates order inquiry fields and rejects invalid quantities or order types", () => {
  const valid = {
    name: "Taylor Customer",
    email: "taylor@example.com",
    phone: "",
    orderType: "Custom Apparel",
    garment: "Hoodie",
    quantity: "12",
    color: "Black",
    size: "Mixed",
    notes: "Front graphic",
    rush: "false",
  };
  assert.equal(orderInquirySchema.safeParse(valid).success, true);
  assert.equal(orderInquirySchema.safeParse({ ...valid, quantity: "0" }).success, false);
  assert.equal(orderInquirySchema.safeParse({ ...valid, orderType: "Other" }).success, false);
  assert.equal(orderInquirySchema.safeParse({ ...valid, extra: "unexpected" }).success, false);
});

test("checks upload extension and file signature before storage", () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  assert.deepEqual(
    validateDesignUpload({ fileName: "C:\\fakepath\\artwork.PNG", buffer: png }),
    { safeFileName: "artwork.PNG", extension: "png" },
  );
  assert.equal(
    validateDesignUpload({ fileName: "artwork.png", buffer: Buffer.from("not png") }),
    undefined,
  );
  assert.equal(
    validateDesignUpload({ fileName: "artwork.exe", buffer: Buffer.from("MZ") }),
    undefined,
  );
  assert.deepEqual(
    validateDesignUpload({ fileName: "artwork.pdf", buffer: Buffer.from("%PDF-1.7") }),
    { safeFileName: "artwork.pdf", extension: "pdf" },
  );
});
