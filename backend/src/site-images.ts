import type { Pool } from "pg";

export type SiteImageSlot = "hero" | "gallery";
export type SiteImage = { id: string; slot: SiteImageSlot; alt: string };

export const maxSiteImageBytes = 5 * 1024 * 1024;
export const maxGalleryImages = 12;

// Identifies the real format from the file's first bytes instead of trusting its name or declared type.
export const detectImageType = (
  bytes: Buffer,
): { extension: string; contentType: string } | null => {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { extension: "png", contentType: "image/png" };
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { extension: "jpg", contentType: "image/jpeg" };
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { extension: "webp", contentType: "image/webp" };
  }
  return null;
};

export const cleanAltText = (value: unknown): string =>
  typeof value === "string"
    ? value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120)
    : "";

export const listSiteImages = async (pool: Pool): Promise<SiteImage[]> => {
  const result = await pool.query<{ id: string; slot: SiteImageSlot; alt_text: string }>(
    `SELECT id, slot, alt_text FROM site_images
     WHERE deleted_at IS NULL ORDER BY created_at`,
  );
  return result.rows.map((row) => ({ id: row.id, slot: row.slot, alt: row.alt_text }));
};

export const addSiteImage = async (
  pool: Pool,
  image: { id: string; slot: SiteImageSlot; objectKey: string; contentType: string; alt: string },
): Promise<{ ok: true } | { ok: false; reason: "gallery_full" }> => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext('site_images'))");
    if (image.slot === "hero") {
      await client.query(
        "UPDATE site_images SET deleted_at = now() WHERE slot = 'hero' AND deleted_at IS NULL",
      );
    } else {
      const count = await client.query<{ total: string }>(
        "SELECT count(*) AS total FROM site_images WHERE slot = 'gallery' AND deleted_at IS NULL",
      );
      if (Number(count.rows[0]?.total ?? 0) >= maxGalleryImages) {
        await client.query("ROLLBACK");
        return { ok: false, reason: "gallery_full" };
      }
    }
    await client.query(
      `INSERT INTO site_images (id, slot, object_key, content_type, alt_text)
       VALUES ($1, $2, $3, $4, $5)`,
      [image.id, image.slot, image.objectKey, image.contentType, image.alt],
    );
    await client.query("COMMIT");
    return { ok: true };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const removeSiteImages = async (pool: Pool, ids: readonly string[]): Promise<number> => {
  if (!ids.length) return 0;
  const result = await pool.query(
    "UPDATE site_images SET deleted_at = now() WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL",
    [ids],
  );
  return result.rowCount ?? 0;
};

export const getSiteImageFile = async (
  pool: Pool,
  id: string,
): Promise<{ objectKey: string; contentType: string } | null> => {
  const result = await pool.query<{ object_key: string; content_type: string }>(
    "SELECT object_key, content_type FROM site_images WHERE id = $1 AND deleted_at IS NULL",
    [id],
  );
  const row = result.rows[0];
  return row ? { objectKey: row.object_key, contentType: row.content_type } : null;
};
