import {
  AlreadyMemberError,
  type BrandingInput,
  canManage,
  DEFAULT_BRAND_COLOR,
  DEFAULT_PANEL_MAX_DAYS_AHEAD,
  ForbiddenError,
  InvalidTenantError,
  type Membership,
  type NewTenantInput,
  parseBranding,
  parseNewTenant,
  type Tenant,
  TenantNotFoundError,
} from "../domain/tenant";
import type { Clock, IdGenerator, TenantRepository } from "./ports";

export function makeTenants(deps: {
  tenants: TenantRepository;
  clock: Clock;
  ids: IdGenerator;
}) {
  const { tenants, clock, ids } = deps;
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
        timeZone: data.timeZone,
        brandColor: DEFAULT_BRAND_COLOR,
        logoUrl: null,
        welcomeMessage: null,
        notifyEmail: null,
        panelMaxDaysAhead: DEFAULT_PANEL_MAX_DAYS_AHEAD,
        createdAt: now,
      };
      await tenants.createWithOwner(tenant, userId, now);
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
      const { panelMaxDaysAhead, ...branding } = parseBranding(input);
      const updated: Tenant = {
        ...membership.tenant,
        ...branding,
        panelMaxDaysAhead:
          panelMaxDaysAhead ?? membership.tenant.panelMaxDaysAhead,
      };
      await tenants.update(updated);
      return updated;
    },

    /** Where booking notices go: the tenant's address or the owner's. */
    async notifyEmailOf(tenant: Tenant): Promise<string | null> {
      return tenant.notifyEmail ?? (await tenants.findOwnerEmail(tenant.id));
    },

    members: (tenantId: string) => tenants.listMembers(tenantId),
  };
}
