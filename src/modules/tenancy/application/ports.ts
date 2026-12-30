import type { InvitableRole, Invitation } from "../domain/invitation";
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
  removeMember(tenantId: string, userId: string): Promise<void>;
  /** Never touches an owner. */
  setMemberRole(
    tenantId: string,
    userId: string,
    role: InvitableRole,
  ): Promise<void>;

  /** One per business and address: a new one replaces the old one, id included. */
  saveInvitation(invitation: Invitation): Promise<void>;
  findInvitation(id: string): Promise<Invitation | null>;
  /** Oldest first, expired ones included. */
  listInvitations(tenantId: string): Promise<Invitation[]>;
  listInvitationsForEmail(email: string): Promise<Invitation[]>;
  deleteInvitation(tenantId: string, id: string): Promise<void>;
  /**
   * Adds the membership and deletes the invitation in one transaction. Fails
   * if the user already belongs to a business or the invitation is gone.
   */
  acceptInvitation(
    invitation: Invitation,
    userId: string,
    at: Date,
  ): Promise<void>;
  /** Returns how many were deleted. */
  deleteExpiredInvitations(now: Date): Promise<number>;
}

export interface TokenGenerator {
  /** A secret for a link: at least 128 random bits, URL-safe. */
  next(): string;
}

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(): string;
}
