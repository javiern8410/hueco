import { and, asc, desc, eq, isNotNull, lte, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  memberships,
  tenantContracts,
  tenantInvitations,
  tenantLogos,
  tenants,
  user,
} from "@/db/schema";
import type { TenantRepository } from "../application/ports";
import type { Invitation } from "../domain/invitation";
import type { Tenant } from "../domain/tenant";

type Row = typeof tenants.$inferSelect;

const toInvitation = (
  row: typeof tenantInvitations.$inferSelect,
): Invitation => ({ ...row });

const toTenant = (row: Row): Tenant => ({
  id: row.id,
  name: row.name,
  slug: row.slug,
  brandColor: row.brandColor,
  // Links to other sites (before logos were uploaded here) are not shown.
  logoUrl: row.logoUrl?.startsWith("/logo/") ? row.logoUrl : null,
  timeZone: row.timeZone,
  welcomeMessage: row.welcomeMessage,
  notifyEmail: row.notifyEmail,
  panelMaxDaysAhead: row.panelMaxDaysAhead,
  remindersEnabled: row.remindersEnabled,
  clientsChooseResource: row.clientsChooseResource,
  legal:
    row.legalName &&
    row.taxId &&
    row.legalAddress &&
    row.privacyEmail &&
    row.contractVersion &&
    row.contractAcceptedAt
      ? {
          name: row.legalName,
          taxId: row.taxId,
          address: row.legalAddress,
          privacyEmail: row.privacyEmail,
          extra: row.legalExtra,
          dpo: row.dpoContact,
          contractVersion: row.contractVersion,
          contractAcceptedAt: row.contractAcceptedAt,
          contractAcceptedBy: row.contractAcceptedBy ?? "",
        }
      : null,
  retentionMonths: row.retentionMonths,
  createdAt: row.createdAt,
});

export const drizzleTenantRepository: TenantRepository = {
  async createWithOwner(tenant, ownerUserId, at) {
    await db().transaction(async (tx) => {
      const { legal: _legal, ...values } = tenant;
      await tx.insert(tenants).values(values);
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
    // Legal data and retention are the owner's, and only saveLegal writes
    // them: a save from a stale copy must not undo the owner's choice.
    const {
      id,
      createdAt: _createdAt,
      legal: _legal,
      retentionMonths: _retentionMonths,
      ...values
    } = tenant;
    await db().update(tenants).set(values).where(eq(tenants.id, id));
  },

  async saveLegal({ id, legal, retentionMonths }, change) {
    await db().transaction(async (tx) => {
      await tx
        .update(tenants)
        .set({
          legalName: legal.name,
          taxId: legal.taxId,
          legalAddress: legal.address,
          privacyEmail: legal.privacyEmail,
          legalExtra: legal.extra,
          dpoContact: legal.dpo,
          contractVersion: legal.contractVersion,
          contractAcceptedAt: legal.contractAcceptedAt,
          contractAcceptedBy: legal.contractAcceptedBy,
          retentionMonths,
        })
        .where(eq(tenants.id, id));
      await tx.insert(tenantContracts).values({
        id: change.id,
        tenantId: id,
        version: legal.contractVersion,
        legalName: legal.name,
        taxId: legal.taxId,
        legalAddress: legal.address,
        text: change.text,
        retentionMonths,
        acceptedByUserId: change.userId,
        acceptedBy: change.by,
        acceptedAt: change.at,
      });
    });
  },

  async findContract(tenantId) {
    const [row] = await db()
      .select({ text: tenantContracts.text })
      .from(tenantContracts)
      .where(
        and(
          eq(tenantContracts.tenantId, tenantId),
          isNotNull(tenantContracts.text),
        ),
      )
      .orderBy(desc(tenantContracts.acceptedAt))
      .limit(1);
    return row?.text ?? null;
  },

  async saveLogo(tenantId, logo) {
    if (!logo) {
      await db().delete(tenantLogos).where(eq(tenantLogos.tenantId, tenantId));
      return;
    }
    const values = { mime: logo.mime, data: Buffer.from(logo.data) };
    await db()
      .insert(tenantLogos)
      .values({ tenantId, ...values })
      .onConflictDoUpdate({ target: tenantLogos.tenantId, set: values });
  },

  async findLogo(tenantId) {
    const [row] = await db()
      .select({ mime: tenantLogos.mime, data: tenantLogos.data })
      .from(tenantLogos)
      .where(eq(tenantLogos.tenantId, tenantId))
      .limit(1);
    return row ?? null;
  },

  async listAll() {
    return (await db().select().from(tenants)).map(toTenant);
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

  async removeMember(tenantId, userId) {
    await db()
      .delete(memberships)
      .where(
        and(eq(memberships.tenantId, tenantId), eq(memberships.userId, userId)),
      );
  },

  async setMemberRole(tenantId, userId, role) {
    await db()
      .update(memberships)
      .set({ role })
      .where(
        and(
          eq(memberships.tenantId, tenantId),
          eq(memberships.userId, userId),
          ne(memberships.role, "owner"),
        ),
      );
  },

  async saveInvitation(invitation) {
    const { tenantId: _tenantId, email: _email, ...rest } = invitation;
    await db()
      .insert(tenantInvitations)
      .values(invitation)
      .onConflictDoUpdate({
        target: [tenantInvitations.tenantId, tenantInvitations.email],
        set: rest,
      });
  },

  async findInvitation(id) {
    const [row] = await db()
      .select()
      .from(tenantInvitations)
      .where(eq(tenantInvitations.id, id))
      .limit(1);
    return row ? toInvitation(row) : null;
  },

  async listInvitations(tenantId) {
    const rows = await db()
      .select()
      .from(tenantInvitations)
      .where(eq(tenantInvitations.tenantId, tenantId))
      .orderBy(asc(tenantInvitations.createdAt));
    return rows.map(toInvitation);
  },

  async listInvitationsForEmail(email) {
    const rows = await db()
      .select()
      .from(tenantInvitations)
      .where(eq(tenantInvitations.email, email))
      .orderBy(asc(tenantInvitations.createdAt));
    return rows.map(toInvitation);
  },

  async deleteInvitation(tenantId, id) {
    await db()
      .delete(tenantInvitations)
      .where(
        and(
          eq(tenantInvitations.tenantId, tenantId),
          eq(tenantInvitations.id, id),
        ),
      );
  },

  async acceptInvitation(invitation, userId, at) {
    await db().transaction(async (tx) => {
      const gone = await tx
        .delete(tenantInvitations)
        .where(eq(tenantInvitations.id, invitation.id))
        .returning({ id: tenantInvitations.id });
      if (gone.length === 0) throw new Error("Invitation gone");
      // The unique index on user_id refuses a second business.
      await tx.insert(memberships).values({
        tenantId: invitation.tenantId,
        userId,
        role: invitation.role,
        createdAt: at,
      });
    });
  },

  async deleteExpiredInvitations(now) {
    const rows = await db()
      .delete(tenantInvitations)
      .where(lte(tenantInvitations.expiresAt, now))
      .returning({ id: tenantInvitations.id });
    return rows.length;
  },
};
