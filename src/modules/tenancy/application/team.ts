import { createHash, timingSafeEqual } from "node:crypto";
import {
  INVITATION_DAYS,
  InvalidInvitationError,
  type InvitableRole,
  type Invitation,
  InvitationEmailMismatchError,
  type InvitationInput,
  InvitationNotFoundError,
  isExpired,
  MAX_PENDING_INVITATIONS,
  parseInvitation,
} from "../domain/invitation";
import {
  AlreadyMemberError,
  canManage,
  ForbiddenError,
  type Membership,
  type Role,
  type Tenant,
} from "../domain/tenant";
import type {
  Clock,
  IdGenerator,
  TenantRepository,
  TokenGenerator,
} from "./ports";

const hash = (token: string) =>
  createHash("sha256").update(token).digest("hex");

const sameHash = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Who is acting, as the panel knows them. */
export interface TeamActor {
  readonly name: string;
}

/** The account trying to accept: only a confirmed address counts. */
export interface Invitee {
  readonly id: string;
  readonly email: string;
  readonly emailVerified: boolean;
}

export interface Member {
  readonly userId: string;
  readonly name: string;
  readonly email: string;
  readonly role: Role;
}

/** Who has access to a business's panel, and how they get it. */
export function makeTeam(deps: {
  tenants: TenantRepository;
  clock: Clock;
  ids: IdGenerator;
  tokens: TokenGenerator;
}) {
  const { tenants, clock, ids, tokens } = deps;

  const assertManager = (membership: Membership) => {
    if (!canManage(membership.role)) throw new ForbiddenError();
  };

  /** Issues a fresh secret and expiry; the old link stops working. */
  async function issue(
    membership: Membership,
    by: TeamActor,
    email: string,
    role: InvitableRole,
    id: string,
  ): Promise<{ invitation: Invitation; token: string }> {
    const token = tokens.next();
    const now = clock.now();
    const invitation: Invitation = {
      id,
      tenantId: membership.tenant.id,
      email,
      role,
      tokenHash: hash(token),
      invitedByName: by.name,
      createdAt: now,
      expiresAt: new Date(now.getTime() + INVITATION_DAYS * 86_400_000),
    };
    await tenants.saveInvitation(invitation);
    return { invitation, token };
  }

  async function findMember(membership: Membership, userId: string) {
    const member = (await tenants.listMembers(membership.tenant.id)).find(
      (m) => m.userId === userId,
    );
    if (!member) throw new ForbiddenError();
    return member;
  }

  return {
    members: (tenantId: string): Promise<Member[]> =>
      tenants.listMembers(tenantId),

    /** Pending ones, for owners and admins. */
    async invitations(membership: Membership): Promise<Invitation[]> {
      assertManager(membership);
      const now = clock.now();
      return (await tenants.listInvitations(membership.tenant.id)).filter(
        (i) => !isExpired(i, now),
      );
    },

    /**
     * Owners and admins invite. Inviting an address again replaces its
     * invitation: new role, new link, seven more days.
     */
    async invite(
      membership: Membership,
      by: TeamActor,
      input: InvitationInput,
    ): Promise<{ invitation: Invitation; token: string }> {
      assertManager(membership);
      const { email, role } = parseInvitation(input);
      const tenantId = membership.tenant.id;
      const members = await tenants.listMembers(tenantId);
      if (members.some((m) => m.email.toLowerCase() === email))
        throw new InvalidInvitationError({
          email: "Esta persona ya tiene acceso a tu panel",
        });
      const now = clock.now();
      const pending = (await tenants.listInvitations(tenantId)).filter(
        (i) => !isExpired(i, now),
      );
      const again = pending.find((i) => i.email === email);
      if (!again && pending.length >= MAX_PENDING_INVITATIONS)
        throw new InvalidInvitationError({
          email: `Tienes ${MAX_PENDING_INVITATIONS} invitaciones pendientes. Anula alguna antes de enviar otra.`,
        });
      return issue(membership, by, email, role, ids.next());
    },

    /** Same address and role, a new link. */
    async resend(
      membership: Membership,
      by: TeamActor,
      id: string,
    ): Promise<{ invitation: Invitation; token: string }> {
      assertManager(membership);
      const found = await tenants.findInvitation(id);
      if (!found || found.tenantId !== membership.tenant.id)
        throw new InvitationNotFoundError();
      return issue(membership, by, found.email, found.role, ids.next());
    },

    async revoke(membership: Membership, id: string): Promise<Invitation> {
      assertManager(membership);
      const found = await tenants.findInvitation(id);
      if (!found || found.tenantId !== membership.tenant.id)
        throw new InvitationNotFoundError();
      await tenants.deleteInvitation(membership.tenant.id, id);
      return found;
    },

    /** What the link shows, or null if it does not work. */
    async byLink(
      id: string,
      token: string,
    ): Promise<{ invitation: Invitation; tenant: Tenant } | null> {
      const invitation = await tenants.findInvitation(id);
      if (
        !invitation ||
        isExpired(invitation, clock.now()) ||
        !sameHash(invitation.tokenHash, hash(token))
      )
        return null;
      const tenant = await tenants.findById(invitation.tenantId);
      return tenant ? { invitation, tenant } : null;
    },

    /** Invitations waiting for this account, once its address is confirmed. */
    async pendingFor(
      invitee: Invitee,
    ): Promise<{ invitation: Invitation; tenant: Tenant }[]> {
      if (!invitee.emailVerified) return [];
      const now = clock.now();
      const found = await tenants.listInvitationsForEmail(
        invitee.email.toLowerCase(),
      );
      const out: { invitation: Invitation; tenant: Tenant }[] = [];
      for (const invitation of found) {
        if (isExpired(invitation, now)) continue;
        const tenant = await tenants.findById(invitation.tenantId);
        if (tenant) out.push({ invitation, tenant });
      }
      return out;
    },

    /**
     * Joins the business. Only the invited address, confirmed, and only an
     * account with no business yet (one per account).
     */
    async accept(invitee: Invitee, id: string): Promise<Tenant> {
      const invitation = await tenants.findInvitation(id);
      if (!invitation || isExpired(invitation, clock.now()))
        throw new InvitationNotFoundError();
      if (
        !invitee.emailVerified ||
        invitee.email.toLowerCase() !== invitation.email
      )
        throw new InvitationEmailMismatchError();
      if (await tenants.findMembershipByUser(invitee.id))
        throw new AlreadyMemberError();
      try {
        await tenants.acceptInvitation(invitation, invitee.id, clock.now());
      } catch (error) {
        // Two clicks at once, or a business created meanwhile.
        if (await tenants.findMembershipByUser(invitee.id))
          throw new AlreadyMemberError();
        if (!(await tenants.findInvitation(id)))
          throw new InvitationNotFoundError();
        throw error;
      }
      const tenant = await tenants.findById(invitation.tenantId);
      if (!tenant) throw new InvitationNotFoundError();
      return tenant;
    },

    /**
     * Takes away someone's access at once. Nobody removes the owner or
     * themselves, and an admin removes members only.
     */
    async remove(membership: Membership, userId: string): Promise<Member> {
      assertManager(membership);
      const member = await findMember(membership, userId);
      if (
        member.role === "owner" ||
        member.userId === membership.userId ||
        (membership.role === "admin" && member.role === "admin")
      )
        throw new ForbiddenError();
      await tenants.removeMember(membership.tenant.id, userId);
      return member;
    },

    /** Only the owner changes roles, and never their own. */
    async changeRole(
      membership: Membership,
      userId: string,
      role: InvitableRole,
    ): Promise<Member> {
      if (membership.role !== "owner") throw new ForbiddenError();
      if (role !== "admin" && role !== "member") throw new ForbiddenError();
      const member = await findMember(membership, userId);
      if (member.role === "owner") throw new ForbiddenError();
      await tenants.setMemberRole(membership.tenant.id, userId, role);
      return { ...member, role };
    },

    /** Daily clean-up. */
    purgeExpired: () => tenants.deleteExpiredInvitations(clock.now()),
  };
}
