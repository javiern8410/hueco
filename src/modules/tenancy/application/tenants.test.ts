import { describe, expect, it } from "vitest";
import {
  AlreadyMemberError,
  contrastRatio,
  ForbiddenError,
  InvalidTenantError,
  isSpanishTaxId,
  legalReady,
  textOnBrand,
} from "../domain/tenant";
import { createInMemoryTenantRepository } from "../infrastructure/in-memory-tenant-repository";
import { makeTenants } from "./tenants";

function setup() {
  const repository = createInMemoryTenantRepository([
    { id: "u1", name: "Ana", email: "ana@example.com" },
  ]);
  let n = 0;
  const tenants = makeTenants({
    tenants: repository,
    clock: { now: () => new Date("2026-12-19T10:00:00Z") },
    ids: { next: () => `t${++n}` },
  });
  return { tenants, repository };
}

describe("tenants", () => {
  it("creates a tenant for a user, with a slug from the name", async () => {
    const { tenants } = setup();
    const tenant = await tenants.create("u1", {
      name: "Peluquería Álvarez",
      slug: "",
      timeZone: "Europe/Madrid",
    });
    expect(tenant.slug).toBe("peluqueria-alvarez");
    expect((await tenants.membershipOf("u1"))?.role).toBe("owner");
    expect(await tenants.notifyEmailOf(tenant)).toBe("ana@example.com");
    await expect(
      tenants.create("u1", {
        name: "Otra",
        slug: "",
        timeZone: "Europe/Madrid",
      }),
    ).rejects.toBeInstanceOf(AlreadyMemberError);
  });

  it("rejects reserved and taken slugs", async () => {
    const { tenants } = setup();
    await expect(
      tenants.create("u1", {
        name: "Panel",
        slug: "panel",
        timeZone: "Europe/Madrid",
      }),
    ).rejects.toBeInstanceOf(InvalidTenantError);
    await tenants.create("u1", {
      name: "Clínica Sol",
      slug: "",
      timeZone: "Europe/Madrid",
    });
    await expect(
      tenants.create("u2", {
        name: "Clínica Sol",
        slug: "",
        timeZone: "Europe/Madrid",
      }),
    ).rejects.toThrow(/Invalid tenant/);
  });

  it("gives the address to only one of two businesses created at once", async () => {
    const { tenants, repository } = setup();
    repository.addUser({ id: "u2", name: "Bea", email: "bea@example.com" });
    // The other signup saved between this one's check and its save.
    const slugTaken = repository.slugTaken;
    let stale = false;
    repository.slugTaken = async (slug) => {
      if (stale) {
        stale = false;
        return false;
      }
      return slugTaken(slug);
    };
    await tenants.create("u1", {
      name: "Clínica Sol",
      slug: "clinica-sol",
      timeZone: "Europe/Madrid",
    });
    stale = true;
    const error = await tenants
      .create("u2", {
        name: "Clínica Sol",
        slug: "clinica-sol",
        timeZone: "Europe/Madrid",
      })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(InvalidTenantError);
    expect((error as InvalidTenantError).fields.slug).toBe(
      "Esta dirección ya está en uso",
    );
    expect(await tenants.membershipOf("u2")).toBeNull();
  });

  it("updates branding for managers only", async () => {
    const { tenants } = setup();
    const tenant = await tenants.create("u1", {
      name: "Clínica Sol",
      slug: "",
      timeZone: "Europe/Madrid",
    });
    const branding = {
      name: "Clínica Sol",
      brandColor: "#0F766E",
      timeZone: "Atlantic/Canary",
      welcomeMessage: "Bienvenido",
      notifyEmail: "",
    };
    const updated = await tenants.updateBranding(
      { tenant, userId: "u1", role: "owner" },
      branding,
    );
    expect(updated).toMatchObject({
      brandColor: "#0F766E",
      logoUrl: null,
      timeZone: "Atlantic/Canary",
      // Not sent: the current value (90 by default) stays.
      panelMaxDaysAhead: 90,
    });
    const longer = await tenants.updateBranding(
      { tenant: updated, userId: "u1", role: "owner" },
      { ...branding, panelMaxDaysAhead: "180" },
    );
    expect(longer.panelMaxDaysAhead).toBe(180);
    expect(longer.remindersEnabled).toBe(true);
    const quiet = await tenants.updateBranding(
      { tenant: longer, userId: "u1", role: "owner" },
      { ...branding, remindersEnabled: false },
    );
    expect(quiet.remindersEnabled).toBe(false);
    // Left out: kept.
    expect(
      (
        await tenants.updateBranding(
          { tenant: quiet, userId: "u1", role: "owner" },
          branding,
        )
      ).remindersEnabled,
    ).toBe(false);
    for (const bad of ["0", "731", "2.5", "mucho"]) {
      await expect(
        tenants.updateBranding(
          { tenant, userId: "u1", role: "owner" },
          { ...branding, panelMaxDaysAhead: bad },
        ),
      ).rejects.toMatchObject({
        fields: { panelMaxDaysAhead: expect.any(String) },
      });
    }
    await expect(
      tenants.updateBranding(
        { tenant, userId: "u2", role: "member" },
        branding,
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      tenants.updateBranding(
        { tenant, userId: "u1", role: "owner" },
        { ...branding, brandColor: "red" },
      ),
    ).rejects.toBeInstanceOf(InvalidTenantError);
  });

  it("lets managers decide whether clients choose who attends them", async () => {
    const { tenants } = setup();
    const tenant = await tenants.create("u1", {
      name: "Salón Gil",
      slug: "",
      timeZone: "Europe/Madrid",
    });
    expect(tenant.clientsChooseResource).toBe(true);
    const off = await tenants.setClientsChooseResource(
      { tenant, userId: "u1", role: "owner" },
      false,
    );
    expect(off.clientsChooseResource).toBe(false);
    expect((await tenants.byId(tenant.id)).clientsChooseResource).toBe(false);
    await expect(
      tenants.setClientsChooseResource(
        { tenant: off, userId: "u2", role: "member" },
        true,
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("needs a valid identity and the contract accepted", async () => {
    const { tenants } = setup();
    const tenant = await tenants.create("u1", {
      name: "Clínica Sol",
      slug: "",
      timeZone: "Europe/Madrid",
    });
    expect(legalReady(tenant)).toBe(false);
    const owner = { tenant, userId: "u1", role: "owner" } as const;
    const input = {
      legalName: "Ana Pérez",
      taxId: "12345678-z",
      legalAddress: "Calle Mayor 1, 46001 Valencia",
      privacyEmail: "Ana@example.com",
      retentionMonths: "24",
      legalExtra: "",
      dpoContact: "",
      terms: true,
      contract: true,
      notHealth: true,
    } as const;
    await expect(
      tenants.acceptContract(
        { ...owner, role: "admin" },
        "Ana",
        input,
        "Texto",
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      tenants.acceptContract(
        owner,
        "Ana",
        {
          ...input,
          taxId: "12345678A",
          contract: false as true,
        },
        "Texto",
      ),
    ).rejects.toMatchObject({
      fields: { taxId: expect.any(String), contract: expect.any(String) },
    });
    const saved = await tenants.acceptContract(owner, "Ana", input, "Texto");
    expect(legalReady(saved)).toBe(true);
    expect(saved).toMatchObject({
      retentionMonths: 24,
      legal: { taxId: "12345678Z", privacyEmail: "ana@example.com" },
    });
    expect(await tenants.contractOf(saved.id)).toBe("Texto");

    // A new address does not touch what was accepted.
    if (!saved.legal) throw new Error("no legal data");
    await tenants.updateLegal(
      { ...owner, tenant: { ...saved, legal: saved.legal } },
      "Ana",
      { ...input, legalAddress: "Calle Menor 2, 46001 Valencia" },
    );
    expect((await tenants.byId(saved.id)).legal).toMatchObject({
      address: "Calle Menor 2, 46001 Valencia",
      contractAcceptedBy: "Ana",
    });
    expect(await tenants.contractOf(saved.id)).toBe("Texto");
  });

  it("checks Spanish tax ids", () => {
    for (const ok of ["12345678Z", "X1234567L", "B12345674", "Q2826000H"])
      expect(isSpanishTaxId(ok), ok).toBe(true);
    for (const bad of ["12345678A", "B12345678", "1234567Z", "", "ABC"])
      expect(isSpanishTaxId(bad), bad).toBe(false);
  });

  it("takes logos by their content, never SVG", async () => {
    const { tenants } = setup();
    const tenant = await tenants.create("u1", {
      name: "Clínica Sol",
      slug: "",
      timeZone: "Europe/Madrid",
    });
    const owner = { tenant, userId: "u1", role: "owner" } as const;
    await expect(
      tenants.saveLogo(owner, new TextEncoder().encode("<svg onload=x>")),
    ).rejects.toBeInstanceOf(InvalidTenantError);
    await tenants.saveLogo(owner, new Uint8Array([0x89, 0x50, 0x4e, 0x47]));
    expect((await tenants.byId(tenant.id)).logoUrl).toMatch(/^\/logo\/t1\?v=/);
  });

  it("picks readable text on the brand color", () => {
    expect(textOnBrand("#3450B0")).toBe("#FFFFFF");
    expect(textOnBrand("#FDE68A")).toBe("#111827");
    expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21);
  });
});
