import { cronAuthorized } from "@/lib/cron";
import { tenantContext } from "@/lib/tenant-context";
import { booking } from "@/modules/scheduling";
import { legalReady, tenants } from "@/modules/tenancy";

/**
 * Daily, in the afternoon (vercel.json): reminds tomorrow's clients of their
 * booking. Logs figures only.
 */
export async function GET(request: Request) {
  if (!cronAuthorized(request))
    return new Response("Unauthorized", { status: 401 });

  let sent = 0;
  let failed = 0;
  for (const tenant of await tenants.all()) {
    if (!legalReady(tenant) || !tenant.remindersEnabled) continue;
    try {
      const result = await booking().sendReminders(await tenantContext(tenant));
      sent += result.sent;
      failed += result.failed;
    } catch (error) {
      // One business must not stop the rest.
      failed += 1;
      console.error("[reminders] failed", tenant.id, error);
    }
  }
  const result = { sent, failed };
  console.info("[reminders] sent", result);
  return Response.json(result, { status: failed ? 500 : 200 });
}
