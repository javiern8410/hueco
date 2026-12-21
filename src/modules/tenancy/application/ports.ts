import type { Membership, Role, Tenant, TenantLegal } from "../domain/tenant";

// Driven ports: implemented in infrastructure/, injected in index.ts.
export interface TenantRepository {
  /** Creates the tenant and the owner's membership in one transaction. */
  createWithOwner(tenant: Tenant, ownerUserId: string, at: Date): Promise<void>;
  findBySlug(slug: string): Promise<Tenant | null>;
  findById(id: string): Promise<Tenant | null>;
  slugTaken(slug: string): Promise<boolean>;
  /** The tenant the user works in (one per user for now). */
  findMembershipByUser(userId: string): Promise<Membership | null>;
  /** Email of the oldest owner, for notices when the tenant has none set. */
  findOwnerEmail(tenantId: string): Promise<string | null>;
  /** Saves everything but the legal data and the contract. */
  update(tenant: Tenant): Promise<void>;
  /** Saves the legal data and adds a row to its history. */
  saveLegal(
    tenant: Tenant & { legal: TenantLegal },
    change: {
      id: string;
      userId: string;
      by: string;
      at: Date;
      /** The contract accepted, or null when only the data changes. */
      text: string | null;
    },
  ): Promise<void>;
  /** The latest contract accepted, whole. */
  findContract(tenantId: string): Promise<string | null>;
  /** Null removes it. */
  saveLogo(
    tenantId: string,
    logo: { mime: string; data: Uint8Array } | null,
  ): Promise<void>;
  findLogo(
    tenantId: string,
  ): Promise<{ mime: string; data: Uint8Array } | null>;
  listAll(): Promise<Tenant[]>;
  listMembers(
    tenantId: string,
  ): Promise<{ userId: string; name: string; email: string; role: Role }[]>;
}

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(): string;
}
