import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import {
  legalReady,
  type Membership,
  type Tenant,
  type TenantLegal,
  tenants,
} from "@/modules/tenancy";
import { auth } from "./server";

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
}

/** The signed-in user, or null. Deduplicated per request. */
export const currentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const { id, name, email } = session.user;
  return { id, name, email };
});

/** For pages behind login. Sends visitors to the sign-in page. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await currentUser();
  if (!user) redirect("/entrar");
  return user;
}

/** The user and their business, whether or not its contract is in order. */
export const requireBusiness = cache(
  async (): Promise<{ user: CurrentUser; membership: Membership }> => {
    const user = await requireUser();
    const membership = await tenants.membershipOf(user.id);
    if (!membership) redirect("/onboarding");
    return { user, membership };
  },
);

type ReadyMembership = Membership & { tenant: Tenant & { legal: TenantLegal } };

/**
 * For the dashboard, pages and actions alike. Nothing about a client may be
 * seen or changed before the business has accepted the processing contract
 * (RGPD art. 28.3), so without it everyone goes to that step.
 */
export const requireMembership = cache(
  async (): Promise<{ user: CurrentUser; membership: ReadyMembership }> => {
    const { user, membership } = await requireBusiness();
    const { tenant } = membership;
    if (!legalReady(tenant)) redirect("/onboarding");
    return { user, membership: { ...membership, tenant } };
  },
);
