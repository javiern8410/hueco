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
  CONTRACT_VERSION,
  canManage,
  DEFAULT_PANEL_MAX_DAYS_AHEAD,
  DEFAULT_TIME_ZONE,
  ForbiddenError,
  InvalidTenantError,
  legalReady,
  MAX_PANEL_DAYS_AHEAD,
  type Membership,
  PENINSULAR_TIME_ZONE,
  RESERVED_SLUGS,
  RETENTION_OPTIONS,
  type Role,
  slugify,
  type Tenant,
  type TenantField,
  type TenantLegal,
  TenantNotFoundError,
  textOnBrand,
} from "./domain/tenant";
