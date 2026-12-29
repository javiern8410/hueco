import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
} from "node:crypto";

// Encryption for blocked data (LOPDGDD art. 32) and keyed hashes for the
// booking limits. The secret is BLOCKED_DATA_KEY: losing it makes what is
// blocked unreadable, so it must not change while there is blocked data.

// The "hueco" salt is a fixed key-derivation constant from before the rename to
// Guardahora. It is never shown; changing it would make blocked data unreadable.
const derive = (secret: string, use: string) =>
  Buffer.from(hkdfSync("sha256", secret, "hueco", use, 32));

/** AES-256-GCM: "v1.iv.tag.data", in base64url. */
export function seal(secret: string, plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", derive(secret, "blocked"), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const parts = [iv, cipher.getAuthTag(), data];
  return ["v1", ...parts.map((part) => part.toString("base64url"))].join(".");
}

/** Throws if the text was changed or the secret is another one. */
export function unseal(secret: string, sealed: string): string {
  const [version, iv, tag, data] = sealed.split(".");
  if (version !== "v1" || !iv || !tag || data === undefined)
    throw new Error("Unknown sealed format");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    derive(secret, "blocked"),
    Buffer.from(iv, "base64url"),
    { authTagLength: 16 },
  );
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(data, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

/** Not reversible without the secret, unlike a plain hash of an IP. */
export const keyedHash = (secret: string, value: string) =>
  createHmac("sha256", derive(secret, "limits")).update(value).digest("hex");
