import "server-only";
import { makeTenants } from "./application/tenants";
import { drizzleTenantRepository } from "./infrastructure/drizzle-tenant-repository";

// Composition root: the module's public API. Import from "@/modules/tenancy" only.
export const tenants = makeTenants({
  tenants: drizzleTenantRepository,
  clock: { now: () => new Date() },
  ids: { next: () => crypto.randomUUID() },
});

export {
  AlreadyMemberError,
  type BrandingInput,
  canManage,
  DEFAULT_PANEL_MAX_DAYS_AHEAD,
  DEFAULT_TIME_ZONE,
  ForbiddenError,
  InvalidTenantError,
  MAX_PANEL_DAYS_AHEAD,
  type Membership,
  RESERVED_SLUGS,
  type Role,
  slugify,
  type Tenant,
  type TenantField,
  TenantNotFoundError,
  textOnBrand,
} from "./domain/tenant";
