import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Vercel sends CRON_SECRET as a bearer token. Without one, nothing runs. */
export function cronAuthorized(request: Request): boolean {
  const secret = env().CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  return Boolean(
    secret && timingSafeEqual(digest(given), digest(`Bearer ${secret}`)),
  );
}
