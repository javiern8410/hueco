import "server-only";
import type { Actor, TenantContext } from "@/modules/scheduling";
import { type Tenant, tenants } from "@/modules/tenancy";

/** Bridges the two modules: what scheduling needs to know about a tenant. */
export async function tenantContext(
  tenant: Tenant,
  /** The signed-in team member, in the panel; absent on public pages. */
  actor?: Actor,
): Promise<TenantContext> {
  return {
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    timeZone: tenant.timeZone,
    notifyEmail: await tenants.notifyEmailOf(tenant),
    panelMaxDaysAhead: tenant.panelMaxDaysAhead,
    clientsChooseResource: tenant.clientsChooseResource,
    actor: actor ?? null,
  };
}
