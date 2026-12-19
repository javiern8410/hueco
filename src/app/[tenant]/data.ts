import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { TenantNotFoundError, tenants } from "@/modules/tenancy";

/** Tenant by public slug, or 404. Deduplicated per request. */
export const tenantBySlug = cache(async (slug: string) => {
  try {
    return await tenants.bySlug(slug);
  } catch (error) {
    if (error instanceof TenantNotFoundError) notFound();
    throw error;
  }
});
