import "server-only";
import { type CurrentUser, requireMembership } from "@/auth/session";
import type { Actor, TenantContext } from "@/modules/scheduling";
import { tenantContext } from "./tenant-context";

/** The team member, as the activity log names them. */
export const actorOf = (user: CurrentUser): Actor => ({
  userId: user.id,
  name: user.name || user.email,
});

/** For panel actions: the business, with the signed-in member as the actor. */
export async function panelContext(): Promise<TenantContext> {
  const { user, membership } = await requireMembership();
  return tenantContext(membership.tenant, actorOf(user));
}
