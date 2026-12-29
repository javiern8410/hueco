import {
  AlreadyMemberError,
  type BrandingInput,
  CONTRACT_VERSION,
  canManage,
  DEFAULT_BRAND_COLOR,
  DEFAULT_PANEL_MAX_DAYS_AHEAD,
  DEFAULT_RETENTION_MONTHS,
  ForbiddenError,
  InvalidTenantError,
  type LegalDataInput,
  type LegalInput,
  logoMime,
  MAX_LOGO_BYTES,
  type Membership,
  type NewTenantInput,
  PENINSULAR_TIME_ZONE,
  parseBranding,
  parseLegal,
  parseLegalData,
  parseNewTenant,
  type Tenant,
  type TenantLegal,
  TenantNotFoundError,
} from "../domain/tenant";
import type { Clock, IdGenerator, TenantRepository } from "./ports";

export function makeTenants(deps: {
  tenants: TenantRepository;
  clock: Clock;
  ids: IdGenerator;
}) {
  const { tenants, clock, ids } = deps;

  const identity = (data: ReturnType<typeof parseLegalData>) => ({
    name: data.legalName,
    taxId: data.taxId,
    address: data.legalAddress,
    privacyEmail: data.privacyEmail,
    extra: data.legalExtra,
    dpo: data.dpoContact,
  });

  /** It binds the business: only the owner. */
  const assertOwner = (membership: Membership) => {
    if (membership.role !== "owner") throw new ForbiddenError();
  };

  return {
    /** Onboarding: a signed-up user creates their business. */
    async create(userId: string, input: NewTenantInput): Promise<Tenant> {
      const data = parseNewTenant(input);
      if (await tenants.findMembershipByUser(userId)) {
        throw new AlreadyMemberError();
      }
      if (await tenants.slugTaken(data.slug)) {
        throw new InvalidTenantError({ slug: "Esta dirección ya está en uso" });
      }
      const now = clock.now();
      const tenant: Tenant = {
        id: ids.next(),
        name: data.name,
        slug: data.slug,
        timeZone: PENINSULAR_TIME_ZONE,
        brandColor: DEFAULT_BRAND_COLOR,
        logoUrl: null,
        welcomeMessage: null,
        notifyEmail: null,
        panelMaxDaysAhead: DEFAULT_PANEL_MAX_DAYS_AHEAD,
        remindersEnabled: true,
        clientsChooseResource: true,
        legal: null,
        retentionMonths: DEFAULT_RETENTION_MONTHS,
        createdAt: now,
      };
      try {
        await tenants.createWithOwner(tenant, userId, now);
      } catch (error) {
        // Two requests at once: the database lets only one through, both
        // for the same user and for the same address.
        if (await tenants.findMembershipByUser(userId))
          throw new AlreadyMemberError();
        if (await tenants.slugTaken(data.slug))
          throw new InvalidTenantError({
            slug: "Esta dirección ya está en uso",
          });
        throw error;
      }
      return tenant;
    },

    membershipOf: (userId: string) => tenants.findMembershipByUser(userId),

    async bySlug(slug: string): Promise<Tenant> {
      const tenant = await tenants.findBySlug(slug.toLowerCase());
      if (!tenant) throw new TenantNotFoundError();
      return tenant;
    },

    async byId(id: string): Promise<Tenant> {
      const tenant = await tenants.findById(id);
      if (!tenant) throw new TenantNotFoundError();
      return tenant;
    },

    async updateBranding(
      membership: Membership,
      input: BrandingInput,
    ): Promise<Tenant> {
      if (!canManage(membership.role)) throw new ForbiddenError();
      const { panelMaxDaysAhead, remindersEnabled, ...branding } =
        parseBranding(input);
      const updated: Tenant = {
        ...membership.tenant,
        ...branding,
        panelMaxDaysAhead:
          panelMaxDaysAhead ?? membership.tenant.panelMaxDaysAhead,
        remindersEnabled:
          remindersEnabled ?? membership.tenant.remindersEnabled,
      };
      await tenants.update(updated);
      return updated;
    },

    /** Whether clients pick who attends them. Owners and admins. */
    async setClientsChooseResource(
      membership: Membership,
      value: boolean,
    ): Promise<Tenant> {
      if (!canManage(membership.role)) throw new ForbiddenError();
      const updated: Tenant = {
        ...membership.tenant,
        clientsChooseResource: value,
      };
      await tenants.update(updated);
      return updated;
    },

    /** Checks the form without saving, so the contract can be written out. */
    checkLegal(membership: Membership, input: LegalInput) {
      assertOwner(membership);
      return identity(parseLegal(input));
    },

    /** The business's identity and its acceptance of the contract with us. */
    async acceptContract(
      membership: Membership,
      by: string,
      input: LegalInput,
      /** Everything accepted, word for word. */
      text: string,
    ): Promise<Tenant> {
      assertOwner(membership);
      const data = parseLegal(input);
      const at = clock.now();
      const updated = {
        ...membership.tenant,
        retentionMonths: data.retentionMonths,
        legal: {
          ...identity(data),
          contractVersion: CONTRACT_VERSION,
          contractAcceptedAt: at,
          contractAcceptedBy: by,
        },
      };
      await tenants.saveLegal(updated, {
        id: ids.next(),
        userId: membership.userId,
        by,
        at,
        text,
      });
      return updated;
    },

    /** Corrects the identity or the retention period, kept in the history. */
    async updateLegal(
      membership: Membership & { tenant: { legal: TenantLegal } },
      by: string,
      input: LegalDataInput,
    ): Promise<void> {
      assertOwner(membership);
      const data = parseLegalData(input);
      await tenants.saveLegal(
        {
          ...membership.tenant,
          retentionMonths: data.retentionMonths,
          legal: { ...membership.tenant.legal, ...identity(data) },
        },
        {
          id: ids.next(),
          userId: membership.userId,
          by,
          at: clock.now(),
          text: null,
        },
      );
    },

    /** The contract as it was accepted. */
    contractOf: (tenantId: string) => tenants.findContract(tenantId),

    /** An image, or null to remove it. */
    async saveLogo(membership: Membership, data: Uint8Array | null) {
      if (!canManage(membership.role)) throw new ForbiddenError();
      const { tenant } = membership;
      if (!data) {
        await tenants.saveLogo(tenant.id, null);
        await tenants.update({ ...tenant, logoUrl: null });
        return;
      }
      if (data.length > MAX_LOGO_BYTES)
        throw new InvalidTenantError({ logoUrl: "Máximo 300 KB" });
      const mime = logoMime(data);
      if (!mime)
        throw new InvalidTenantError({
          logoUrl: "Usa una imagen PNG, JPG o WebP",
        });
      await tenants.saveLogo(tenant.id, { mime, data });
      // The version busts caches when the image changes.
      const logoUrl = `/logo/${tenant.id}?v=${clock.now().getTime()}`;
      await tenants.update({ ...tenant, logoUrl });
    },

    logo: (tenantId: string) => tenants.findLogo(tenantId),

    all: () => tenants.listAll(),

    /** Where booking notices go: the tenant's address or the owner's. */
    async notifyEmailOf(tenant: Tenant): Promise<string | null> {
      return tenant.notifyEmail ?? (await tenants.findOwnerEmail(tenant.id));
    },

    members: (tenantId: string) => tenants.listMembers(tenantId),
  };
}
