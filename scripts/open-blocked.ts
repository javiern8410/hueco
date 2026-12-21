// Opens the blocked data of one business (LOPDGDD art. 32), only to hand it to
// a judge, the public prosecutor or a competent authority, or to put its
// destruction on hold. Every use is written down before anything is shown.
//
//   pnpm blocked:open --tenant <slug> --who "<name>" --reason "<request no.>"
//     [--record <id>]          only that record (default: list ids and dates)
//     [--hold "<reason>"]      do not destroy that record while it lasts
//     [--release]              back to its normal date
//
// The contents are printed: send them nowhere else and clear the screen.
import { parseArgs } from "node:util";
import { config } from "dotenv";

config({ path: [".env.local", ".env"], quiet: true });

async function main() {
  const { values: args } = parseArgs({
    options: {
      tenant: { type: "string" },
      who: { type: "string" },
      reason: { type: "string" },
      record: { type: "string" },
      hold: { type: "string" },
      release: { type: "boolean" },
    },
  });
  if (!args.tenant || !args.who || !args.reason)
    throw new Error("Needs --tenant, --who and --reason.");
  if ((args.hold || args.release) && !args.record)
    throw new Error("--hold and --release need --record.");

  const { db } = await import("@/db");
  const { blockedAccessLog, blockedRecords } = await import("@/db/schema");
  const { blockedDataKey } = await import("@/lib/env");
  const { unseal } = await import("@/lib/sealed");
  const { tenants } = await import("@/modules/tenancy");
  const { and, asc, eq } = await import("drizzle-orm");

  const tenant = await tenants.bySlug(args.tenant);
  const records = await db()
    .select()
    .from(blockedRecords)
    .where(
      and(
        eq(blockedRecords.tenantId, tenant.id),
        args.record ? eq(blockedRecords.id, args.record) : undefined,
      ),
    )
    .orderBy(asc(blockedRecords.blockedAt));
  const action = args.hold ? "hold: " : args.release ? "release: " : "";
  await db()
    .insert(blockedAccessLog)
    .values({
      id: crypto.randomUUID(),
      tenantId: tenant.id,
      recordIds: records.map((r) => r.id),
      who: args.who,
      reason: `${args.record ? action || "open: " : "list: "}${args.reason}`,
      createdAt: new Date(),
    });
  if (args.record && (args.hold || args.release)) {
    await db()
      .update(blockedRecords)
      .set({ holdReason: args.hold ?? null })
      .where(
        and(
          eq(blockedRecords.tenantId, tenant.id),
          eq(blockedRecords.id, args.record),
        ),
      );
    console.log("Done.");
    return;
  }
  for (const record of records) {
    const { payload, ...rest } = record;
    console.log(rest);
    if (args.record) console.log(JSON.parse(unseal(blockedDataKey(), payload)));
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
