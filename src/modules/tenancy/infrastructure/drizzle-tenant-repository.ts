import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships, tenants, user } from "@/db/schema";
import type { TenantRepository } from "../application/ports";
import type { Tenant } from "../domain/tenant";

type Row = typeof tenants.$inferSelect;

const toTenant = (row: Row): Tenant => ({
  id: row.id,
  name: row.name,
  slug: row.slug,
  brandColor: row.brandColor,
  logoUrl: row.logoUrl,
  timeZone: row.timeZone,
  welcomeMessage: row.welcomeMessage,
  notifyEmail: row.notifyEmail,
  panelMaxDaysAhead: row.panelMaxDaysAhead,
  createdAt: row.createdAt,
});

export const drizzleTenantRepository: TenantRepository = {
  async createWithOwner(tenant, ownerUserId, at) {
    await db().transaction(async (tx) => {
      await tx.insert(tenants).values(tenant);
      await tx.insert(memberships).values({
        tenantId: tenant.id,
        userId: ownerUserId,
        role: "owner",
        createdAt: at,
      });
    });
  },

  async findBySlug(slug) {
    const [row] = await db()
      .select()
      .from(tenants)
      .where(eq(tenants.slug, slug))
      .limit(1);
    return row ? toTenant(row) : null;
  },

  async findById(id) {
    const [row] = await db()
      .select()
      .from(tenants)
      .where(eq(tenants.id, id))
      .limit(1);
    return row ? toTenant(row) : null;
  },

  async slugTaken(slug) {
    const rows = await db()
      .select({ id: tenants.id })
      .from(tenants)
      .where(eq(tenants.slug, slug))
      .limit(1);
    return rows.length > 0;
  },

  async findMembershipByUser(userId) {
    const [row] = await db()
      .select({ tenant: tenants, role: memberships.role })
      .from(memberships)
      .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
      .where(eq(memberships.userId, userId))
      .orderBy(asc(memberships.createdAt))
      .limit(1);
    return row
      ? { tenant: toTenant(row.tenant), userId, role: row.role }
      : null;
  },

  async findOwnerEmail(tenantId) {
    const [row] = await db()
      .select({ email: user.email })
      .from(memberships)
      .innerJoin(user, eq(user.id, memberships.userId))
      .where(
        and(eq(memberships.tenantId, tenantId), eq(memberships.role, "owner")),
      )
      .orderBy(asc(memberships.createdAt))
      .limit(1);
    return row?.email ?? null;
  },

  async update(tenant) {
    const { id, createdAt: _createdAt, ...values } = tenant;
    await db().update(tenants).set(values).where(eq(tenants.id, id));
  },

  async listMembers(tenantId) {
    return db()
      .select({
        userId: memberships.userId,
        name: user.name,
        email: user.email,
        role: memberships.role,
      })
      .from(memberships)
      .innerJoin(user, eq(user.id, memberships.userId))
      .where(eq(memberships.tenantId, tenantId))
      .orderBy(asc(memberships.createdAt));
  },
};
