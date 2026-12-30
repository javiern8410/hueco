import type { TenantRepository } from "../application/ports";
import type { Invitation } from "../domain/invitation";
import type { Role, Tenant } from "../domain/tenant";

type User = { id: string; name: string; email: string };

/** For unit tests. `users` stands in for the identity tables. */
export function createInMemoryTenantRepository(
  users: User[] = [],
): TenantRepository & { addUser(user: User): void } {
  const tenants = new Map<string, Tenant>();
  const members: { tenantId: string; userId: string; role: Role; at: Date }[] =
    [];
  const userList = [...users];
  const contracts = new Map<string, string>();
  const logos = new Map<string, { mime: string; data: Uint8Array }>();
  let invitations: Invitation[] = [];

  return {
    addUser: (user) => userList.push(user),
    async createWithOwner(tenant, ownerUserId, at) {
      if ([...tenants.values()].some((t) => t.slug === tenant.slug)) {
        throw new Error("duplicate slug");
      }
      if (members.some((m) => m.userId === ownerUserId)) {
        throw new Error("duplicate member");
      }
      tenants.set(tenant.id, tenant);
      members.push({
        tenantId: tenant.id,
        userId: ownerUserId,
        role: "owner",
        at,
      });
    },
    findBySlug: async (slug) =>
      [...tenants.values()].find((t) => t.slug === slug) ?? null,
    findById: async (id) => tenants.get(id) ?? null,
    slugTaken: async (slug) =>
      [...tenants.values()].some((t) => t.slug === slug),
    async findMembershipByUser(userId) {
      const member = members
        .filter((m) => m.userId === userId)
        .sort((a, b) => a.at.getTime() - b.at.getTime())[0];
      const tenant = member && tenants.get(member.tenantId);
      return tenant ? { tenant, userId, role: member.role } : null;
    },
    async findOwnerEmail(tenantId) {
      const owner = members.find(
        (m) => m.tenantId === tenantId && m.role === "owner",
      );
      return userList.find((u) => u.id === owner?.userId)?.email ?? null;
    },
    async update(tenant) {
      const saved = tenants.get(tenant.id);
      tenants.set(tenant.id, {
        ...tenant,
        legal: saved?.legal ?? null,
        retentionMonths: saved?.retentionMonths ?? tenant.retentionMonths,
      });
    },
    async saveLegal(tenant, change) {
      tenants.set(tenant.id, tenant);
      if (change.text) contracts.set(tenant.id, change.text);
    },
    findContract: async (tenantId) => contracts.get(tenantId) ?? null,
    async saveLogo(tenantId, logo) {
      if (logo) logos.set(tenantId, logo);
      else logos.delete(tenantId);
    },
    findLogo: async (tenantId) => logos.get(tenantId) ?? null,
    listAll: async () => [...tenants.values()],
    async listMembers(tenantId) {
      return members
        .filter((m) => m.tenantId === tenantId)
        .flatMap((m) => {
          const user = userList.find((u) => u.id === m.userId);
          return user
            ? [
                {
                  userId: user.id,
                  name: user.name,
                  email: user.email,
                  role: m.role,
                },
              ]
            : [];
        });
    },
    async removeMember(tenantId, userId) {
      const i = members.findIndex(
        (m) => m.tenantId === tenantId && m.userId === userId,
      );
      if (i >= 0) members.splice(i, 1);
    },
    async setMemberRole(tenantId, userId, role) {
      const member = members.find(
        (m) =>
          m.tenantId === tenantId && m.userId === userId && m.role !== "owner",
      );
      if (member) member.role = role;
    },
    async saveInvitation(invitation) {
      invitations = invitations
        .filter(
          (i) =>
            !(
              i.tenantId === invitation.tenantId && i.email === invitation.email
            ),
        )
        .concat(invitation);
    },
    findInvitation: async (id) => invitations.find((i) => i.id === id) ?? null,
    listInvitations: async (tenantId) =>
      invitations
        .filter((i) => i.tenantId === tenantId)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
    listInvitationsForEmail: async (email) =>
      invitations.filter((i) => i.email === email),
    async deleteInvitation(tenantId, id) {
      invitations = invitations.filter(
        (i) => !(i.tenantId === tenantId && i.id === id),
      );
    },
    async acceptInvitation(invitation, userId, at) {
      if (members.some((m) => m.userId === userId))
        throw new Error("duplicate member");
      if (!invitations.some((i) => i.id === invitation.id))
        throw new Error("invitation gone");
      invitations = invitations.filter((i) => i.id !== invitation.id);
      members.push({
        tenantId: invitation.tenantId,
        userId,
        role: invitation.role,
        at,
      });
    },
    async deleteExpiredInvitations(now) {
      const before = invitations.length;
      invitations = invitations.filter(
        (i) => i.expiresAt.getTime() > now.getTime(),
      );
      return before - invitations.length;
    },
  };
}
