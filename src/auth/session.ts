import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { type Membership, tenants } from "@/modules/tenancy";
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

/**
 * For the dashboard: the user and the business they work for.
 * Users without a business are sent to onboarding.
 */
export const requireMembership = cache(
  async (): Promise<{ user: CurrentUser; membership: Membership }> => {
    const user = await requireUser();
    const membership = await tenants.membershipOf(user.id);
    if (!membership) redirect("/onboarding");
    return { user, membership };
  },
);
