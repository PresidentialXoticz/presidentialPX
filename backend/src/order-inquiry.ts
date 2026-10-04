import { z } from "zod";

export const orderInquirySchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().max(25).refine(
    (value) => value === "" || /^[+()\d .-]{7,25}$/.test(value),
    "Enter a valid phone number or leave it blank",
  ),
  orderType: z.enum([
    "DTF Graphic Printing",
    "Custom Apparel",
    "Drinkware / Accessories",
    "Bulk / Business Order",
    "Not Sure Yet",
  ]),
  garment: z.string().trim().max(120),
  quantity: z.coerce.number().int().safe().min(1).max(100000),
  color: z.string().trim().max(80),
  size: z.string().trim().max(120),
  notes: z.string().trim().max(1000),
  rush: z.enum(["true", "false"]),
}).strict();

const allowedExtensions = new Set(["png", "jpg", "jpeg", "pdf", "ai", "svg"]);

export const validateDesignUpload = ({
  fileName,
  buffer,
}: {
  fileName: string;
  buffer: Buffer;
}): { safeFileName: string; extension: string } | undefined => {
  if (!buffer.length || buffer.length > 10 * 1024 * 1024) return undefined;
  const normalizedName = fileName.replace(/\\/g, "/").split("/").pop() ?? "";
  const extension = normalizedName.split(".").pop()?.toLowerCase() ?? "";
  if (!allowedExtensions.has(extension)) return undefined;

  const isPng = buffer.length >= 8 && buffer.subarray(0, 8).equals(
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  );
  const isJpeg = buffer.length >= 3 &&
    buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const startsWith = (prefix: string) => buffer.subarray(0, Buffer.byteLength(prefix))
    .equals(Buffer.from(prefix));
  const isPdf = startsWith("%PDF-");
  const isPostScript = startsWith("%!");
  const isSvg = extension === "svg" &&
    buffer.toString("utf8", 0, Math.min(buffer.length, 16_384)).includes("<svg");

  const matchesExtension =
    (extension === "png" && isPng) ||
    ((extension === "jpg" || extension === "jpeg") && isJpeg) ||
    (extension === "pdf" && isPdf) ||
    (extension === "ai" && (isPdf || isPostScript)) ||
    (extension === "svg" && isSvg);
  if (!matchesExtension) return undefined;

  const safeFileName = normalizedName
    .replace(/[^\w .()-]/g, "_")
    .replace(/^\.+/, "")
    .slice(0, 180);
  if (!safeFileName) return undefined;
  return { safeFileName, extension };
};
