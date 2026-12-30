// Demo data for trying Guardahora locally: a test user who owns a business with
// services, opening hours, clients (with tags and notes) and bookings.
//
//   pnpm db:seed
//
// Runs the app's own use cases, so the data is what the app would create.
// Safe to run twice: if the demo user exists, it does nothing.
// Local only: refuses to run against anything but localhost.
//
// TEST CREDENTIALS (local only, not a real account): see DEMO below.
import { config } from "dotenv";

config({ path: [".env.local", ".env"], quiet: true });
// Nothing is sent from here, not even to the local mailbox.
delete process.env.RESEND_API_KEY;

const DEMO = {
  name: "Javier Demo",
  email: "demo@guardahora.test",
  password: "guardahora-demo-2026",
  business: "Estudio Lúa (demo)",
  slug: "estudio-lua",
};

async function main() {
  const url = new URL(process.env.DATABASE_URL ?? "postgres://invalid");
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new Error(
      `db:seed only runs against a local database, not ${url.hostname}.`,
    );
  }

  // Imported after the env is loaded: these modules read it on first use.
  const { auth } = await import("@/auth/server");
  const { tenantContext } = await import("@/lib/tenant-context");
  const { tenants } = await import("@/modules/tenancy");
  const { contractFor } = await import("@/lib/legal-docs");
  const { booking, consent, contacts, eventTypes } = await import(
    "@/modules/scheduling"
  );
  const { db } = await import("@/db");
  const { renameLegacyDemo } = await import("./legacy-demo");
  await renameLegacyDemo();
  const { bookings, consentEvents, user } = await import("@/db/schema");
  const { and, asc, desc, eq, isNotNull, lt } = await import("drizzle-orm");

  /**
   * Back-office data (CRM iteration 2): a booking made by the team, notes on
   * past visits and a no-show. Added once, also to demos created before it.
   */
  const addBackOfficeData = async (tenantId: string) => {
    const [noted] = await db()
      .select({ id: bookings.id })
      .from(bookings)
      .where(
        and(eq(bookings.tenantId, tenantId), isNotNull(bookings.internalNote)),
      )
      .limit(1);
    if (noted) return false;
    const context = await tenantContext(await tenants.byId(tenantId));
    const past = await db()
      .select({ id: bookings.id })
      .from(bookings)
      .where(
        and(eq(bookings.tenantId, tenantId), lt(bookings.startsAt, new Date())),
      )
      .orderBy(asc(bookings.startsAt));
    const [missed, ...visited] = past;
    if (missed) await booking().markNoShow(context, missed.id);
    const notes = [
      "Corte y peinado. Le gustó el flequillo más corto.",
      "Trajo una foto de referencia; la próxima vez, un tono más claro.",
      "Compró el champú de siempre.",
    ];
    for (const [i, visit] of visited.entries()) {
      const note = notes[i % notes.length];
      if (note) await booking().setInternalNote(context, visit.id, note);
    }
    // Carmen phoned (no email): booked by the team for the next free time.
    const [carmen] = await contacts.list(tenantId, { search: "Carmen" });
    const services = await eventTypes.list(tenantId);
    const service = services.find((t) => /^(Corte|Sesión)/.test(t.title));
    if (carmen && service) {
      const from = new Date();
      const slots = await booking().slots(
        context,
        { ...service, minNoticeMinutes: 24 * 60 },
        from,
        new Date(from.getTime() + 14 * 24 * 60 * 60 * 1000),
      );
      const start = slots[5];
      if (start) {
        await booking().bookByStaff(context, {
          eventTypeId: service.id,
          start: start.toISOString(),
          contactId: carmen.id,
          internalNote: "Llamó por teléfono. Usa un corte del bono.",
          notifyAttendee: false,
        });
      }
    }
    return true;
  };

  /**
   * Privacy data (CRM iteration 3): a client who accepts marketing emails and
   * a second card of the same person, to try merging. Added once.
   */
  const addPrivacyData = async (tenantId: string, userId: string) => {
    const actor = { userId, name: DEMO.name };
    const [asked] = await db()
      .select({ id: consentEvents.id })
      .from(consentEvents)
      .where(eq(consentEvents.tenantId, tenantId))
      .limit(1);
    if (asked) return false;
    const all = await contacts.exportAll(tenantId);
    const andres = all.find((c) => c.name === "Andrés Molina");
    if (andres) {
      // Asked by the team and confirmed by him from his email.
      const context = await tenantContext(await tenants.byId(tenantId), actor);
      await consent().requestByTeam(context, andres.id);
      const [request] = await db()
        .select({ token: consentEvents.token })
        .from(consentEvents)
        .where(eq(consentEvents.contactId, andres.id))
        .orderBy(desc(consentEvents.createdAt))
        .limit(1);
      if (request?.token) await consent().confirmByLink(request.token);
    }
    if (all.some((c) => c.name === "lucia fernandez")) return true;
    // Lucía has a card with email; she also phoned once and got another one.
    await contacts.create(
      tenantId,
      { name: "lucia fernandez", email: null, phone: "611 55 66 77", tags: [] },
      "Llamó para preguntar por el bono.",
      actor,
    );
    return true;
  };

  /**
   * Legal data (made up), the contract accepted and a price on every service:
   * without them the panel and the public page stay closed. Added once.
   */
  const addLegalData = async (userId: string) => {
    const membership = await tenants.membershipOf(userId);
    if (!membership) throw new Error("The demo user has no business.");
    // The test address has no inbox to confirm it from.
    await db()
      .update(user)
      .set({ emailVerified: true })
      .where(eq(user.id, userId));
    const { tenant } = membership;
    if (!tenant.legal) {
      const input = {
        legalName: "Negocio de Prueba, S. L.",
        taxId: "B12345674",
        legalAddress: "Calle de la Prueba 1, 46001 Valencia",
        privacyEmail: "privacidad@guardahora.test",
        legalExtra: "",
        dpoContact: "",
        retentionMonths: "36",
        terms: true,
        contract: true,
        notHealth: true,
      } as const;
      await tenants.acceptContract(
        membership,
        DEMO.name,
        input,
        contractFor({
          ...tenants.checkLegal(membership, input),
          by: DEMO.name,
          at: new Date(),
          retentionMonths: 36,
        }),
      );
    }
    for (const type of await eventTypes.list(tenant.id)) {
      if (type.price) continue;
      await eventTypes.update(tenant.id, type.id, {
        ...type,
        description: type.description ?? "",
        locationValue: type.locationValue ?? "",
        slotIntervalMinutes: String(type.slotIntervalMinutes ?? ""),
        price: "35 €",
      });
    }
    return { tenantId: tenant.id, added: !tenant.legal };
  };

  const [existing] = await db()
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, DEMO.email))
    .limit(1);
  if (existing) {
    const { tenantId, added: legal } = await addLegalData(existing.id);
    const backOffice = await addBackOfficeData(tenantId);
    const privacy = await addPrivacyData(tenantId, existing.id);
    console.log(
      legal || backOffice || privacy
        ? `Demo user already exists (${DEMO.email}). Added the newer demo data.`
        : `Demo user already exists (${DEMO.email}). Nothing to do.`,
    );
    return;
  }

  const { user: owner } = await auth().api.signUpEmail({
    body: { name: DEMO.name, email: DEMO.email, password: DEMO.password },
  });
  const tenant = await tenants.create(owner.id, {
    name: DEMO.business,
    slug: DEMO.slug,
  });
  await addLegalData(owner.id);
  const context = await tenantContext(tenant);

  const service = (
    title: string,
    price: string,
    durationMinutes: number,
    locationType: "in_person" | "video" | "phone",
    locationValue = "",
  ) =>
    eventTypes.create(tenant.id, {
      title,
      slug: "",
      description: "",
      price,
      durationMinutes: String(durationMinutes),
      locationType,
      locationValue,
      bufferBeforeMinutes: "0",
      bufferAfterMinutes: "10",
      minNoticeMinutes: "0",
      maxDaysAhead: "60",
      slotIntervalMinutes: "",
      active: true,
    });
  const firstVisit = await service(
    "Asesoría de imagen",
    "Gratis",
    45,
    "in_person",
    "Calle de Colón 10, Valencia",
  );
  const session = await service(
    "Corte y peinado",
    "35 €",
    60,
    "in_person",
    "Calle de Colón 10, Valencia",
  );
  await service("Consulta por videollamada", "15 €", 30, "video");

  // Clients added by hand (they phoned), with tags and notes.
  const manual = [
    {
      name: "Carmen Ruiz López",
      email: null,
      phone: "611 22 33 44",
      tags: ["VIP", "Bono 10"],
      notes: "Prefiere primera hora. Pagó el bono de 10 cortes en noviembre.",
    },
    {
      name: "Andrés Molina",
      email: "andres.molina@example.com",
      phone: "622 33 44 55",
      tags: ["Color"],
      notes: "Viene cada tres semanas. Le gusta el café solo.",
    },
    {
      name: "Lucía Fernández",
      email: "lucia.fernandez@example.com",
      phone: null,
      tags: ["Bono 10"],
      notes: null,
    },
  ];
  for (const { notes, ...details } of manual) {
    await contacts.create(tenant.id, details, notes);
  }

  // Online bookings in the coming days, through the real booking flow.
  const from = new Date();
  const to = new Date(from.getTime() + 21 * 24 * 60 * 60 * 1000);
  const bookers = [
    ["Luis García", "luis.garcia@example.com", "600 000 001", firstVisit],
    ["Marta Ruiz Fernández", "marta.ruiz@example.com", "", session],
    ["Pablo Sánchez", "pablo.sanchez@example.com", "600 000 003", session],
    ["Andrés Molina", "andres.molina@example.com", "", session],
    ["Elena Navarro", "elena.navarro@example.com", "600 000 005", firstVisit],
  ] as const;
  const created = [];
  for (const [i, [name, email, phone, type]] of bookers.entries()) {
    const slots = await booking().slots(context, type, from, to);
    const start = slots[Math.min(slots.length - 1, 3 + i * 9)];
    if (!start) continue;
    created.push(
      await booking().book(context, type.slug, {
        name,
        email,
        phone,
        notes: i === 1 ? "¿Puedo llevar a mi hija?" : "",
        start: start.toISOString(),
        timeZone: "Europe/Madrid",
      }),
    );
  }
  // One cancelled by the business, so the "Canceladas" tab has something.
  const toCancel = created.at(-1);
  if (toCancel) {
    await booking().cancelByTenant(
      context,
      toCancel.id,
      "Cambio de horario del centro",
    );
  }

  // Past visits: the booking flow only accepts future times, so these go
  // straight to the table (local demo data only).
  const pastFor = async (email: string, daysAgo: number[]) => {
    const list = await contacts.list(tenant.id, { search: email });
    const contact = list.find((c) => c.email === email);
    if (!contact) return;
    for (const days of daysAgo) {
      const start = new Date();
      start.setUTCDate(start.getUTCDate() - days);
      start.setUTCHours(9, 0, 0, 0);
      await db()
        .insert(bookings)
        .values({
          id: crypto.randomUUID(),
          tenantId: tenant.id,
          // The first resource has the business's id (created by the booking flow above).
          resourceId: tenant.id,
          eventTypeId: session.id,
          contactId: contact.id,
          startsAt: start,
          endsAt: new Date(start.getTime() + 60 * 60 * 1000),
          status: "confirmed",
          attendeeName: contact.name,
          attendeeEmail: email,
          attendeePhone: contact.phone,
          attendeeTimeZone: "Europe/Madrid",
          notes: null,
          manageToken: crypto.randomUUID(),
          createdAt: start,
        });
    }
  };
  await pastFor("andres.molina@example.com", [35, 21, 7]);
  await pastFor("luis.garcia@example.com", [14]);
  await addBackOfficeData(tenant.id);
  await addPrivacyData(tenant.id, owner.id);

  console.log("Demo data ready.");
  console.log(`  Business page: /${DEMO.slug}`);
  console.log(
    `  Sign in at /entrar with ${DEMO.email} (password in scripts/seed-demo.ts)`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
