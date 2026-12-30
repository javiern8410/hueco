// Demo data created before the product was renamed (2026-12-29) still says
// "hueco.test" and "Contrato con Hueco". Both seeds call this first, so running
// them again brings an old local database up to date. Local demo data only:
// it touches nothing that is not under the old demo domain.
import { product } from "@/config/product";

const OLD_DOMAIN = "@hueco.test";
const NEW_DOMAIN = "@guardahora.test";
const OLD_NAME = "Hueco";

export async function renameLegacyDemo(): Promise<number> {
  const { db } = await import("@/db");
  const { tenantContracts, tenants, user } = await import("@/db/schema");
  const { and, eq, inArray, like, sql } = await import("drizzle-orm");

  let changed = 0;

  const oldTenants = await db()
    .select({ id: tenants.id })
    .from(tenants)
    .where(like(tenants.privacyEmail, `%${OLD_DOMAIN}`));
  const ids = oldTenants.map((t) => t.id);
  if (ids.length > 0) {
    const contracts = await db()
      .update(tenantContracts)
      .set({
        text: sql`replace(${tenantContracts.text}, ${OLD_NAME}, ${product.name})`,
      })
      .where(
        and(
          inArray(tenantContracts.tenantId, ids),
          like(tenantContracts.text, `%${OLD_NAME}%`),
        ),
      )
      .returning({ id: tenantContracts.id });
    const emails = await db()
      .update(tenants)
      .set({
        privacyEmail: sql`replace(${tenants.privacyEmail}, ${OLD_DOMAIN}, ${NEW_DOMAIN})`,
      })
      .where(inArray(tenants.id, ids))
      .returning({ id: tenants.id });
    changed += contracts.length + emails.length;
  }

  const oldUsers = await db()
    .select({ id: user.id, email: user.email })
    .from(user)
    .where(like(user.email, `%${OLD_DOMAIN}`));
  for (const old of oldUsers) {
    const next = old.email.replace(OLD_DOMAIN, NEW_DOMAIN);
    const [taken] = await db()
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, next));
    // Both exist: keep the old account as it is rather than merge two users.
    if (taken) continue;
    await db().update(user).set({ email: next }).where(eq(user.id, old.id));
    changed += 1;
  }
  if (changed > 0)
    console.log(
      `Renamed ${changed} old demo record(s) from Hueco to ${product.name}.`,
    );
  return changed;
}
