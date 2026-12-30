import { deleteExpired } from "@/auth/limits";
import { cronAuthorized } from "@/lib/cron";
import { contacts } from "@/modules/scheduling";
import { team, tenants } from "@/modules/tenancy";

/**
 * Daily clean-up (vercel.json): erases clients past the period their business
 * chose, destroys blocked data and the business log after their three years
 * and deletes expired sessions, codes, limits and invitations. Logs figures
 * only.
 */
export async function GET(request: Request) {
  if (!cronAuthorized(request))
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
  await contacts.purgeBusinessLog();
  await deleteExpired();
  const invitations = await team.purgeExpired();
  const result = { erased, destroyed, invitations, failed };
  console.info("[privacy] clean-up", result);
  return Response.json(result, { status: failed ? 500 : 200 });
}
