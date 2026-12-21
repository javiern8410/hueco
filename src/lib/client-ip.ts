import "server-only";
import { headers } from "next/headers";

/** The visitor's address, only to count attempts (see src/auth/limits.ts). */
export async function clientIp(): Promise<string> {
  const list = await headers();
  // Vercel overwrites x-real-ip, so a visitor cannot make it up there.
  return (
    list.get("x-real-ip") ??
    list.get("x-forwarded-for")?.split(",")[0].trim() ??
    "unknown"
  );
}
