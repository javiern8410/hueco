import { describe, expect, it } from "vitest";
import {
  AlreadyMemberError,
  contrastRatio,
  ForbiddenError,
  InvalidTenantError,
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
      logoUrl: "",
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
        { ...branding, logoUrl: "http://x" },
      ),
    ).rejects.toBeInstanceOf(InvalidTenantError);
  });

  it("picks readable text on the brand color", () => {
    expect(textOnBrand("#3450B0")).toBe("#FFFFFF");
    expect(textOnBrand("#FDE68A")).toBe("#111827");
    expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21);
  });
});
