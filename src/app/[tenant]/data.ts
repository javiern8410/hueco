import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import {
  type Tenant,
  type TenantLegal,
  TenantNotFoundError,
  tenants,
} from "@/modules/tenancy";

type PublicTenant = Tenant & { legal: TenantLegal };

/**
 * Tenant by public slug, or 404. Without its legal data the page is not
 * public: visitors must know who is behind it (LSSI-CE art. 10).
 */
export const tenantBySlug = cache(async (slug: string) => {
  try {
    const tenant = await tenants.bySlug(slug);
    if (!tenant.legal) notFound();
    return tenant as PublicTenant;
  } catch (error) {
    if (error instanceof TenantNotFoundError) notFound();
    throw error;
  }
});
