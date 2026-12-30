import { describe, expect, it } from "vitest";
import type { Invitation } from "../domain/invitation";
import type { Tenant } from "../domain/tenant";
import type { TenantRepository } from "./ports";

/**
 * Behaviour every TenantRepository adapter must honour.
 * `createUser` must create a user the adapter can see and return its id.
 */
export function tenantRepositoryContract(
  name: string,
  setup: () => Promise<{
    repository: TenantRepository;
    createUser(email: string): Promise<string>;
  }>,
) {
  describe(`TenantRepository contract: ${name}`, () => {
    const unique = () =>
      `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const tenant = (): Tenant => {
      const id = unique();
      return {
        id,
        name: "Clínica Sol",
        slug: `clinica-${id}`,
        brandColor: "#3450B0",
        logoUrl: null,
        timeZone: "Europe/Madrid",
        welcomeMessage: null,
        notifyEmail: null,
        panelMaxDaysAhead: 90,
        remindersEnabled: true,
        clientsChooseResource: true,
        legal: null,
        retentionMonths: 36,
        createdAt: new Date("2026-12-01T10:00:00Z"),
      };
    };

    it("creates a tenant with its owner and finds it by slug and user", async () => {
      const { repository, createUser } = await setup();
      const email = `${unique()}@example.com`;
      const userId = await createUser(email);
      const value = tenant();
      await repository.createWithOwner(value, userId, new Date());

      expect(await repository.findBySlug(value.slug)).toEqual(value);
      expect(await repository.findById(value.id)).toEqual(value);
      expect(await repository.slugTaken(value.slug)).toBe(true);
      const membership = await repository.findMembershipByUser(userId);
      expect(membership?.tenant.id).toBe(value.id);
      expect(membership?.role).toBe("owner");
      expect(await repository.findOwnerEmail(value.id)).toBe(email);
      const members = await repository.listMembers(value.id);
      expect(members).toHaveLength(1);
      expect(members[0]).toMatchObject({ userId, email, role: "owner" });
    });

    it("lets a user own one business only, even when two requests race", async () => {
      const { repository, createUser } = await setup();
      const userId = await createUser(`${unique()}@example.com`);
      const results = await Promise.allSettled([
        repository.createWithOwner(tenant(), userId, new Date()),
        repository.createWithOwner(tenant(), userId, new Date()),
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    });

    it("gives an address to one business only, even when two signups race", async () => {
      const { repository, createUser } = await setup();
      const first = await createUser(`${unique()}@example.com`);
      const second = await createUser(`${unique()}@example.com`);
      const a = tenant();
      const b = { ...tenant(), slug: a.slug };
      const results = await Promise.allSettled([
        repository.createWithOwner(a, first, new Date()),
        repository.createWithOwner(b, second, new Date()),
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      const loser = results[0].status === "rejected" ? first : second;
      // The losing signup is left without a business, ready to try again.
      expect(await repository.findMembershipByUser(loser)).toBeNull();
    });

    it("returns nothing for unknown slugs and users", async () => {
      const { repository } = await setup();
      expect(await repository.findBySlug(`nope-${unique()}`)).toBeNull();
      expect(await repository.slugTaken(`nope-${unique()}`)).toBe(false);
      expect(await repository.findMembershipByUser(unique())).toBeNull();
    });

    it("updates branding fields", async () => {
      const { repository, createUser } = await setup();
      const value = tenant();
      await repository.createWithOwner(
        value,
        await createUser(`${unique()}@example.com`),
        new Date(),
      );
      const updated = {
        ...value,
        brandColor: "#E07445",
        welcomeMessage: "Hola",
        panelMaxDaysAhead: 180,
        remindersEnabled: false,
        clientsChooseResource: false,
      };
      await repository.update(updated);
      expect(await repository.findById(value.id)).toEqual(updated);
    });

    it("saves the legal data, which branding changes never touch, and the logo", async () => {
      const { repository, createUser } = await setup();
      const value = tenant();
      const userId = await createUser(`${unique()}@example.com`);
      await repository.createWithOwner(value, userId, new Date());
      const legal = {
        name: "Clínica Sol, S. L.",
        taxId: "B12345674",
        address: "Calle Mayor 1, 46001 Valencia",
        privacyEmail: "privacidad@example.com",
        extra: null,
        dpo: "dpd@example.com",
        contractVersion: "v1",
        contractAcceptedAt: new Date("2026-12-21T10:00:00Z"),
        contractAcceptedBy: "Ana",
      };
      await repository.saveLegal(
        { ...value, legal, retentionMonths: 24 },
        { id: unique(), userId, by: "Ana", at: new Date(), text: "Contrato" },
      );
      const saved = await repository.findById(value.id);
      expect(saved).toEqual({ ...value, legal, retentionMonths: 24 });
      if (saved)
        await repository.update({
          ...saved,
          name: "Sol",
          legal: null,
          retentionMonths: 6,
        });
      const after = await repository.findById(value.id);
      expect(after?.legal).toEqual(legal);
      expect(after?.retentionMonths).toBe(24);
      expect((await repository.listAll()).some((t) => t.id === value.id)).toBe(
        true,
      );

      const logo = { mime: "image/png", data: new Uint8Array([1, 2, 3]) };
      await repository.saveLogo(value.id, logo);
      const found = await repository.findLogo(value.id);
      expect([...(found?.data ?? [])]).toEqual([1, 2, 3]);
      await repository.saveLogo(value.id, null);
      expect(await repository.findLogo(value.id)).toBeNull();
    });

    const invitation = (tenantId: string, email: string): Invitation => ({
      id: unique(),
      tenantId,
      email,
      role: "member",
      tokenHash: "a".repeat(64),
      invitedByName: "Ana",
      createdAt: new Date("2026-12-30T10:00:00Z"),
      expiresAt: new Date("2027-01-06T10:00:00Z"),
    });

    it("keeps one invitation per business and address, and each business its own", async () => {
      const { repository, createUser } = await setup();
      const a = tenant();
      const b = tenant();
      await repository.createWithOwner(
        a,
        await createUser(`${unique()}@example.com`),
        new Date(),
      );
      await repository.createWithOwner(
        b,
        await createUser(`${unique()}@example.com`),
        new Date(),
      );
      const email = `${unique()}@example.com`;
      const first = invitation(a.id, email);
      await repository.saveInvitation(first);
      const second = { ...invitation(a.id, email), role: "admin" as const };
      await repository.saveInvitation(second);
      const other = invitation(b.id, email);
      await repository.saveInvitation(other);

      expect(await repository.listInvitations(a.id)).toEqual([second]);
      expect(await repository.findInvitation(first.id)).toBeNull();
      expect(await repository.findInvitation(second.id)).toEqual(second);
      expect(await repository.listInvitationsForEmail(email)).toHaveLength(2);

      // Another business's id does nothing.
      await repository.deleteInvitation(b.id, second.id);
      expect(await repository.findInvitation(second.id)).toEqual(second);
      await repository.deleteInvitation(a.id, second.id);
      expect(await repository.listInvitations(a.id)).toEqual([]);
      expect(await repository.listInvitations(b.id)).toEqual([other]);
    });

    it("accepts an invitation once, and never into a second business", async () => {
      const { repository, createUser } = await setup();
      const a = tenant();
      const owner = await createUser(`${unique()}@example.com`);
      await repository.createWithOwner(a, owner, new Date());
      const email = `${unique()}@example.com`;
      const userId = await createUser(email);
      const invited = { ...invitation(a.id, email), role: "admin" as const };
      await repository.saveInvitation(invited);

      const results = await Promise.allSettled([
        repository.acceptInvitation(invited, userId, new Date()),
        repository.acceptInvitation(invited, userId, new Date()),
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect((await repository.findMembershipByUser(userId))?.role).toBe(
        "admin",
      );
      expect(await repository.findInvitation(invited.id)).toBeNull();

      const b = tenant();
      await repository.createWithOwner(
        b,
        await createUser(`${unique()}@example.com`),
        new Date(),
      );
      const again = invitation(b.id, email);
      await repository.saveInvitation(again);
      await expect(
        repository.acceptInvitation(again, userId, new Date()),
      ).rejects.toThrow();
      expect((await repository.findMembershipByUser(userId))?.tenant.id).toBe(
        a.id,
      );
      // Refused, the invitation is still there.
      expect(await repository.findInvitation(again.id)).toEqual(again);
    });

    it("changes and removes members of one business only, never its owner", async () => {
      const { repository, createUser } = await setup();
      const a = tenant();
      const b = tenant();
      const owner = await createUser(`${unique()}@example.com`);
      await repository.createWithOwner(a, owner, new Date());
      await repository.createWithOwner(
        b,
        await createUser(`${unique()}@example.com`),
        new Date(),
      );
      const email = `${unique()}@example.com`;
      const userId = await createUser(email);
      const invited = invitation(a.id, email);
      await repository.saveInvitation(invited);
      await repository.acceptInvitation(invited, userId, new Date());

      await repository.setMemberRole(b.id, userId, "admin");
      await repository.removeMember(b.id, userId);
      expect((await repository.findMembershipByUser(userId))?.role).toBe(
        "member",
      );
      await repository.setMemberRole(a.id, userId, "admin");
      expect((await repository.findMembershipByUser(userId))?.role).toBe(
        "admin",
      );
      await repository.setMemberRole(a.id, owner, "member");
      expect((await repository.findMembershipByUser(owner))?.role).toBe(
        "owner",
      );
      await repository.removeMember(a.id, userId);
      expect(await repository.findMembershipByUser(userId)).toBeNull();
      expect((await repository.listMembers(a.id)).map((m) => m.userId)).toEqual(
        [owner],
      );
    });

    it("deletes expired invitations only", async () => {
      const { repository, createUser } = await setup();
      const a = tenant();
      await repository.createWithOwner(
        a,
        await createUser(`${unique()}@example.com`),
        new Date(),
      );
      const old = {
        ...invitation(a.id, `${unique()}@example.com`),
        expiresAt: new Date("2000-01-01T00:00:00Z"),
      };
      const fresh = {
        ...invitation(a.id, `${unique()}@example.com`),
        expiresAt: new Date("2999-01-01T00:00:00Z"),
      };
      await repository.saveInvitation(old);
      await repository.saveInvitation(fresh);
      expect(
        await repository.deleteExpiredInvitations(
          new Date("2026-12-30T10:00:00Z"),
        ),
      ).toBeGreaterThanOrEqual(1);
      expect(await repository.listInvitations(a.id)).toEqual([fresh]);
    });
  });
}
