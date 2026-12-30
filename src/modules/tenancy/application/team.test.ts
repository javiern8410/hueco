import { describe, expect, it } from "vitest";
import {
  InvalidInvitationError,
  InvitationEmailMismatchError,
  InvitationNotFoundError,
  MAX_PENDING_INVITATIONS,
  maskEmail,
  parseInvitation,
} from "../domain/invitation";
import { AlreadyMemberError, ForbiddenError } from "../domain/tenant";
import { createInMemoryTenantRepository } from "../infrastructure/in-memory-tenant-repository";
import { makeTeam } from "./team";
import { makeTenants } from "./tenants";

const DAY = 86_400_000;

async function setup() {
  const repository = createInMemoryTenantRepository([
    { id: "owner", name: "Ana", email: "ana@example.com" },
    { id: "lucia", name: "Lucía", email: "lucia@example.com" },
    { id: "pepe", name: "Pepe", email: "pepe@example.com" },
    { id: "rival", name: "Rival", email: "rival@example.com" },
  ]);
  let now = new Date("2026-12-30T10:00:00Z");
  const clock = { now: () => now };
  let n = 0;
  const ids = { next: () => `id${++n}` };
  let t = 0;
  const tenants = makeTenants({ tenants: repository, clock, ids });
  const team = makeTeam({
    tenants: repository,
    clock,
    ids,
    tokens: { next: () => `secret-${++t}` },
  });
  await tenants.create("owner", { name: "Peluquería Sol", slug: "sol" });
  await tenants.create("rival", { name: "Otra", slug: "otra" });
  const owner = await tenants.membershipOf("owner");
  const rival = await tenants.membershipOf("rival");
  if (!owner || !rival) throw new Error("setup");
  const verified = (id: string, email: string) => ({
    id,
    email,
    emailVerified: true,
  });
  return {
    team,
    tenants,
    owner,
    rival,
    verified,
    later: (days: number) => {
      now = new Date(now.getTime() + days * DAY);
    },
  };
}

describe("team", () => {
  it("invites by email, and the invited account joins with that role", async () => {
    const { team, tenants, owner, verified } = await setup();
    const { invitation, token } = await team.invite(
      owner,
      { name: "Ana" },
      { email: " Lucia@Example.com ", role: "member" },
    );
    expect(invitation.email).toBe("lucia@example.com");
    expect(invitation.tokenHash).not.toContain(token);
    expect((await team.byLink(invitation.id, token))?.tenant.name).toBe(
      "Peluquería Sol",
    );
    expect(await team.byLink(invitation.id, "otro")).toBeNull();

    const lucia = verified("lucia", "lucia@example.com");
    expect(await team.pendingFor(lucia)).toHaveLength(1);
    const tenant = await team.accept(lucia, invitation.id);
    expect(tenant.id).toBe(owner.tenant.id);
    expect((await tenants.membershipOf("lucia"))?.role).toBe("member");
    // Used once: the link and the list forget it.
    expect(await team.byLink(invitation.id, token)).toBeNull();
    expect(await team.invitations(owner)).toEqual([]);
  });

  it("lets only the invited address, confirmed, accept", async () => {
    const { team, owner, verified } = await setup();
    const { invitation } = await team.invite(
      owner,
      { name: "Ana" },
      { email: "lucia@example.com", role: "admin" },
    );
    await expect(
      team.accept(verified("pepe", "pepe@example.com"), invitation.id),
    ).rejects.toThrow(InvitationEmailMismatchError);
    const unconfirmed = {
      id: "lucia",
      email: "lucia@example.com",
      emailVerified: false,
    };
    await expect(team.accept(unconfirmed, invitation.id)).rejects.toThrow(
      InvitationEmailMismatchError,
    );
    expect(await team.pendingFor(unconfirmed)).toEqual([]);
  });

  it("does not let an account with a business join another", async () => {
    const { team, owner, verified } = await setup();
    const { invitation } = await team.invite(
      owner,
      { name: "Ana" },
      { email: "rival@example.com", role: "member" },
    );
    await expect(
      team.accept(verified("rival", "rival@example.com"), invitation.id),
    ).rejects.toThrow(AlreadyMemberError);
  });

  it("expires after seven days, and a resend gives a new link", async () => {
    const { team, owner, later, verified } = await setup();
    const first = await team.invite(
      owner,
      { name: "Ana" },
      { email: "lucia@example.com", role: "member" },
    );
    later(8);
    expect(await team.byLink(first.invitation.id, first.token)).toBeNull();
    expect(await team.invitations(owner)).toEqual([]);
    await expect(
      team.accept(verified("lucia", "lucia@example.com"), first.invitation.id),
    ).rejects.toThrow(InvitationNotFoundError);

    const again = await team.resend(
      owner,
      { name: "Ana" },
      first.invitation.id,
    );
    expect(again.token).not.toBe(first.token);
    expect(await team.byLink(first.invitation.id, first.token)).toBeNull();
    expect(await team.byLink(again.invitation.id, again.token)).not.toBeNull();
    later(8);
    expect(await team.purgeExpired()).toBe(1);
  });

  it("inviting the same address again replaces the invitation", async () => {
    const { team, owner } = await setup();
    const by = { name: "Ana" };
    const first = await team.invite(owner, by, {
      email: "lucia@example.com",
      role: "member",
    });
    const second = await team.invite(owner, by, {
      email: "lucia@example.com",
      role: "admin",
    });
    const pending = await team.invitations(owner);
    expect(pending).toHaveLength(1);
    expect(pending[0].role).toBe("admin");
    expect(await team.byLink(first.invitation.id, first.token)).toBeNull();
    expect(
      await team.byLink(second.invitation.id, second.token),
    ).not.toBeNull();
  });

  it("refuses bad input, people already in the team and too many pending", async () => {
    const { team, owner } = await setup();
    const by = { name: "Ana" };
    await expect(
      team.invite(owner, by, { email: "no-es-un-correo", role: "member" }),
    ).rejects.toThrow(InvalidInvitationError);
    await expect(
      team.invite(owner, by, { email: "x@example.com", role: "owner" }),
    ).rejects.toThrow(InvalidInvitationError);
    await expect(
      team.invite(owner, by, { email: "ANA@example.com", role: "member" }),
    ).rejects.toThrow(InvalidInvitationError);
    for (let i = 0; i < MAX_PENDING_INVITATIONS; i++)
      await team.invite(owner, by, {
        email: `p${i}@example.com`,
        role: "member",
      });
    await expect(
      team.invite(owner, by, { email: "one-more@example.com", role: "member" }),
    ).rejects.toThrow(InvalidInvitationError);
  });

  it("keeps each business's invitations to itself", async () => {
    const { team, owner, rival } = await setup();
    const { invitation } = await team.invite(
      owner,
      { name: "Ana" },
      { email: "lucia@example.com", role: "member" },
    );
    expect(await team.invitations(rival)).toEqual([]);
    await expect(team.revoke(rival, invitation.id)).rejects.toThrow(
      InvitationNotFoundError,
    );
    await expect(
      team.resend(rival, { name: "Rival" }, invitation.id),
    ).rejects.toThrow(InvitationNotFoundError);
    expect(await team.invitations(owner)).toHaveLength(1);
    await team.revoke(owner, invitation.id);
    expect(await team.invitations(owner)).toEqual([]);
  });

  it("only owners and admins invite; an admin removes members, not admins", async () => {
    const { team, tenants, owner, verified } = await setup();
    const by = { name: "Ana" };
    const join = async (
      id: string,
      email: string,
      role: "admin" | "member",
    ) => {
      const { invitation } = await team.invite(owner, by, { email, role });
      await team.accept(verified(id, email), invitation.id);
      const membership = await tenants.membershipOf(id);
      if (!membership) throw new Error("join");
      return membership;
    };
    const lucia = await join("lucia", "lucia@example.com", "admin");
    const pepe = await join("pepe", "pepe@example.com", "member");

    await expect(
      team.invite(
        pepe,
        { name: "Pepe" },
        { email: "z@example.com", role: "member" },
      ),
    ).rejects.toThrow(ForbiddenError);
    await expect(team.invitations(pepe)).rejects.toThrow(ForbiddenError);
    await expect(team.remove(pepe, "lucia")).rejects.toThrow(ForbiddenError);
    await expect(team.remove(lucia, "owner")).rejects.toThrow(ForbiddenError);
    await expect(team.remove(lucia, "lucia")).rejects.toThrow(ForbiddenError);
    await expect(team.changeRole(lucia, "pepe", "admin")).rejects.toThrow(
      ForbiddenError,
    );

    await team.remove(lucia, "pepe");
    expect(await tenants.membershipOf("pepe")).toBeNull();
    await team.changeRole(owner, "lucia", "member");
    expect((await tenants.membershipOf("lucia"))?.role).toBe("member");
    await expect(team.changeRole(owner, "owner", "member")).rejects.toThrow(
      ForbiddenError,
    );
    await team.remove(owner, "lucia");
    expect((await team.members(owner.tenant.id)).map((m) => m.userId)).toEqual([
      "owner",
    ]);
  });

  it("cannot remove or change people of another business", async () => {
    const { team, owner } = await setup();
    await expect(team.remove(owner, "rival")).rejects.toThrow(ForbiddenError);
    await expect(team.changeRole(owner, "rival", "member")).rejects.toThrow(
      ForbiddenError,
    );
  });
});

describe("invitation helpers", () => {
  it("parses and masks", () => {
    expect(parseInvitation({ email: "A@B.es", role: "member" })).toEqual({
      email: "a@b.es",
      role: "member",
    });
    expect(maskEmail("lucia@example.com")).toBe("l…@example.com");
  });
});
