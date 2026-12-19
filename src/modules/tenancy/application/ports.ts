import type { Membership, Role, Tenant } from "../domain/tenant";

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
  update(tenant: Tenant): Promise<void>;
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
