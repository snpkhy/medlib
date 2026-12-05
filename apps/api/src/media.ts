/**
 * Images for lessons, kept in the MEDIA R2 bucket and named by their content, so the same file is
 * stored once and a name never points at different bytes (which lets browsers cache it forever).
 */
import { isMediaType, MEDIA_MAX_BYTES, MEDIA_TYPES, type MediaType } from "@medlib/shared";

/** The first bytes of each accepted type: the declared type must match the file itself. */
const SIGNATURES: Record<MediaType, (b: Uint8Array) => boolean> = {
  "image/png": (b) => [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((x, i) => b[i] === x),
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/gif": (b) => String.fromCharCode(...b.slice(0, 4)) === "GIF8",
  "image/webp": (b) =>
    String.fromCharCode(...b.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...b.slice(8, 12)) === "WEBP",
};

export type Stored =
  | { ok: true; key: string; created: boolean }
  | { ok: false; status: number; error: string };

/** Checks and stores an uploaded image; the body is the file itself. */
export async function storeImage(bucket: R2Bucket, request: Request): Promise<Stored> {
  const type = (request.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase();
  if (!isMediaType(type)) {
    return { ok: false, status: 415, error: "only PNG, JPEG, WebP and GIF images are accepted" };
  }
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MEDIA_MAX_BYTES) return { ok: false, status: 413, error: "image too large" };
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength > MEDIA_MAX_BYTES)
    return { ok: false, status: 413, error: "image too large" };
  if (bytes.byteLength === 0) return { ok: false, status: 400, error: "the image is empty" };
  if (!SIGNATURES[type](bytes)) {
    return { ok: false, status: 400, error: "the file is not the image type it claims to be" };
  }
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const hex = [...digest.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const key = `${hex}.${MEDIA_TYPES[type]}`;
  if (await bucket.head(key)) return { ok: true, key, created: false };
  await bucket.put(key, bytes, { httpMetadata: { contentType: type } });
  return { ok: true, key, created: true };
}

/** Serves a stored image to anyone; its name is its content, so it may be cached for good. */
export async function serveImage(bucket: R2Bucket, key: string): Promise<Response | null> {
  const object = await bucket.get(key);
  if (!object) return null;
  return new Response(object.body, {
    headers: {
      "content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "cache-control": "public, max-age=31536000, immutable",
      "access-control-allow-origin": "*",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'",
    },
  });
}
