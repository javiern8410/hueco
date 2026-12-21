import { createHash, timingSafeEqual } from "node:crypto";
import { deleteExpired } from "@/auth/limits";
import { env } from "@/lib/env";
import { contacts } from "@/modules/scheduling";
import { tenants } from "@/modules/tenancy";

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Daily clean-up (vercel.json): erases clients past the period their business
 * chose, destroys blocked data after its three years and deletes expired
 * sessions, codes and limits. Logs figures only.
 */
export async function GET(request: Request) {
  const secret = env().CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  if (!secret || !timingSafeEqual(digest(given), digest(`Bearer ${secret}`)))
    return new Response("Unauthorized", { status: 401 });

  let erased = 0;
  let failed = 0;
  for (const tenant of await tenants.all()) {
    // The period is an instruction of the business: none given, none applied.
    if (!tenant.legal) continue;
    try {
      erased += await contacts.applyRetention(
        tenant.id,
        tenant.retentionMonths,
      );
    } catch (error) {
      // One business must not stop the rest.
      failed += 1;
      console.error("[privacy] retention failed", tenant.id, error);
    }
  }
  const destroyed = await contacts.destroyExpiredBlocked();
  await deleteExpired();
  const result = { erased, destroyed, failed };
  console.info("[privacy] clean-up", result);
  return Response.json(result, { status: failed ? 500 : 200 });
}
