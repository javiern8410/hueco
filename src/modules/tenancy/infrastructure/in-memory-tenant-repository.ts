import type { TenantRepository } from "../application/ports";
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
  };
}
