// Demo for showing Guardahora to a dog grooming salon: an invented business with
// its services and prices, opening hours, closed days, clients with their
// dogs, online bookings, past visits with notes, a no-show and a cancellation.
//
//   pnpm db:seed:grooming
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
  name: "Laura Demo",
  email: "canina@guardahora.test",
  password: "peludos-demo-2027",
  business: "Pelusa, peluquería canina (demo)",
  slug: "pelusa-canina",
};

const ADDRESS = "Calle del Doctor Sumsi 20, Valencia";
const DAY_MS = 24 * 60 * 60 * 1000;

async function main() {
  const url = new URL(process.env.DATABASE_URL ?? "postgres://invalid");
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new Error(
      `db:seed:grooming only runs against a local database, not ${url.hostname}.`,
    );
  }

  // Imported after the env is loaded: these modules read it on first use.
  const { auth } = await import("@/auth/server");
  const { tenantContext } = await import("@/lib/tenant-context");
  const { tenants } = await import("@/modules/tenancy");
  const { contractFor } = await import("@/lib/legal-docs");
  const { availability, booking, contacts, eventTypes, resources, zonedParts } =
    await import("@/modules/scheduling");
  const { db } = await import("@/db");
  const { bookings, user } = await import("@/db/schema");
  const { renameLegacyDemo } = await import("./legacy-demo");
  await renameLegacyDemo();
  const { eq } = await import("drizzle-orm");

  const [existing] = await db()
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, DEMO.email))
    .limit(1);
  if (existing) {
    console.log(`Grooming demo already exists (${DEMO.email}). Nothing to do.`);
    return;
  }

  // Account, business, legal data (made up) and the contract.
  const { user: owner } = await auth().api.signUpEmail({
    body: { name: DEMO.name, email: DEMO.email, password: DEMO.password },
  });
  // The test address has no inbox to confirm it from.
  await db()
    .update(user)
    .set({ emailVerified: true })
    .where(eq(user.id, owner.id));
  await tenants.create(owner.id, {
    name: DEMO.business,
    slug: DEMO.slug,
  });
  let membership = await tenants.membershipOf(owner.id);
  if (!membership) throw new Error("The demo user has no business.");
  const legal = {
    legalName: "Negocio de Prueba, S. L.",
    taxId: "B12345674",
    legalAddress: ADDRESS.replace("Valencia", "46006 Valencia"),
    privacyEmail: "privacidad@guardahora.test",
    legalExtra: "",
    dpoContact: "",
    retentionMonths: "24",
    terms: true,
    contract: true,
    notHealth: true,
  } as const;
  await tenants.acceptContract(
    membership,
    DEMO.name,
    legal,
    contractFor({
      ...tenants.checkLegal(membership, legal),
      by: DEMO.name,
      at: new Date(),
      retentionMonths: 24,
    }),
  );
  membership = await tenants.membershipOf(owner.id);
  if (!membership) throw new Error("The demo user has no business.");
  const tenant = await tenants.updateBranding(membership, {
    name: DEMO.business,
    brandColor: "#C2410C",
    welcomeMessage:
      "Baño, corte y mimos para tu perro en Ruzafa. Elige el servicio según su tamaño; si dudas, reserva el grande y lo ajustamos.",
    notifyEmail: "",
    panelMaxDaysAhead: "90",
    remindersEnabled: true,
  });
  const actor = { userId: owner.id, name: DEMO.name };
  const context = await tenantContext(tenant, actor);

  // Tuesday to Friday split shift, Saturday mornings. Closed Sunday and Monday.
  const split = [
    { start: "09:30", end: "14:00" },
    { start: "16:30", end: "20:00" },
  ];
  await availability.save(tenant.id, {
    timeZone: "Europe/Madrid",
    days: [
      { weekday: 2, ranges: split },
      { weekday: 3, ranges: split },
      { weekday: 4, ranges: split },
      { weekday: 5, ranges: split },
      { weekday: 6, ranges: [{ start: "09:30", end: "14:00" }] },
    ],
  });

  // Holidays and time off from today on: the dates of the coming year.
  const today = zonedParts(new Date(), "Europe/Madrid").date;
  const year = Number(today.slice(0, 4));
  const closed = [
    {
      on: "12-24",
      ranges: [{ start: "09:30", end: "13:30" }],
      note: "Nochebuena",
    },
    { on: "12-25", note: "Navidad" },
    {
      on: "12-31",
      ranges: [{ start: "09:30", end: "13:30" }],
      note: "Nochevieja",
    },
    { on: "01-01", note: "Año Nuevo" },
    { on: "01-06", note: "Reyes" },
    { on: "03-19", note: "San José (Fallas)" },
    { on: "08-03", until: "08-16", note: "Vacaciones de verano" },
  ];
  for (const day of closed) {
    let startsOn = `${year}-${day.on}`;
    let endsOn = day.until ? `${year}-${day.until}` : startsOn;
    if (endsOn < today) {
      startsOn = `${year + 1}-${day.on}`;
      endsOn = day.until ? `${year + 1}-${day.until}` : startsOn;
    }
    await availability.addException(context, {
      startsOn,
      endsOn,
      ranges: day.ranges ?? [],
      note: day.note,
    });
  }

  // Services by the dog's size. Prices include VAT.
  const service = (
    title: string,
    description: string,
    price: string,
    durationMinutes: number,
  ) =>
    eventTypes.create(tenant.id, {
      title,
      slug: "",
      description,
      price,
      durationMinutes: String(durationMinutes),
      locationType: "in_person",
      locationValue: ADDRESS,
      bufferBeforeMinutes: "0",
      bufferAfterMinutes: "15",
      minNoticeMinutes: "120",
      maxDaysAhead: "60",
      slotIntervalMinutes: "30",
      active: true,
    });
  const smallBath = await service(
    "Baño y secado · perro pequeño",
    "Hasta 10 kg. Champú según su pelo, secado, cepillado y perfume.",
    "25 €",
    60,
  );
  const bigBath = await service(
    "Baño y secado · perro mediano o grande",
    "Más de 10 kg. Champú según su pelo, secado, cepillado y perfume.",
    "35 €",
    90,
  );
  const fullCut = await service(
    "Corte completo de raza",
    "Baño, secado y corte con tijera o máquina según su raza. Incluye uñas y oídos.",
    "45 €",
    120,
  );
  await service(
    "Deslanado",
    "Para razas de doble capa (husky, pastor, golden). Retira el subpelo muerto.",
    "40 €",
    90,
  );
  const nails = await service(
    "Corte de uñas",
    "Sin baño. Unos minutos, sin cita larga.",
    "8 €",
    15,
  );

  // Clients who phoned, with their dogs.
  const manual = [
    {
      name: "Carmen Ruiz López",
      email: null,
      phone: "611 22 33 44",
      tags: ["Bono 5 baños", "Raza grande"],
      notes:
        "Perro: Thor, golden retriever de 6 años. Se pone nervioso con el secador: secar a baja potencia.",
    },
    {
      name: "Andrés Molina",
      email: "andres.molina@example.com",
      phone: "622 33 44 55",
      tags: ["Caniche", "Cada 4 semanas"],
      notes: "Perra: Kira, caniche toy. Corte en estilo osito, orejas largas.",
    },
    {
      name: "Lucía Fernández",
      email: "lucia.fernandez@example.com",
      phone: null,
      tags: ["Cachorro"],
      notes:
        "Perro: Coco, bichón maltés de 5 meses. Primeras visitas: cortas y con premio.",
    },
  ];
  for (const { notes, ...details } of manual) {
    await contacts.create(tenant.id, details, notes, actor);
  }

  // Two groomers: the first resource becomes Rocío, and Nuria joins. Clients
  // choose who (the default), so the booking page asks "¿Con quién?".
  const [first] = await resources.list(context);
  await resources.update(context, first.id, { name: "Rocío", kind: "person" });
  const nuria = await resources.create(context, {
    name: "Nuria",
    kind: "person",
  });

  // Online bookings in the coming days, through the real booking flow.
  const from = new Date();
  const to = new Date(from.getTime() + 21 * DAY_MS);
  const bookers = [
    [
      "Marta Ruiz Fernández",
      "marta.ruiz@example.com",
      "600 000 002",
      smallBath,
      "Es Lola, una yorkshire de 4 años.",
    ],
    [
      "Pablo Sánchez",
      "pablo.sanchez@example.com",
      "600 000 003",
      fullCut,
      "Schnauzer mediano. El corte de siempre, por favor.",
    ],
    ["Andrés Molina", "andres.molina@example.com", "", fullCut, ""],
    [
      "Elena Navarro",
      "elena.navarro@example.com",
      "600 000 005",
      bigBath,
      "Pastor alemán, suelta mucho pelo.",
    ],
    ["Jorge Martí", "jorge.marti@example.com", "", nails, ""],
    [
      "Sara Gómez",
      "sara.gomez@example.com",
      "600 000 007",
      smallBath,
      "Primera vez. Es un carlino.",
    ],
  ] as const;
  const created: { id: string; startsAt: Date }[] = [];
  for (const [i, [name, email, phone, type, notes]] of bookers.entries()) {
    // Pablo asks for Nuria; Andrés books the same time as Marta, with
    // whoever is free.
    const withNuria = email.startsWith("pablo");
    const slots = await booking().slots(
      context,
      type,
      from,
      to,
      withNuria ? nuria.id : undefined,
    );
    const start: Date | undefined =
      email.startsWith("andres") && created[0]
        ? created[0].startsAt
        : slots[Math.min(slots.length - 1, 2 + i * 11)];
    if (!start) continue;
    created.push(
      await booking().book(
        context,
        type.slug,
        {
          name,
          email,
          phone,
          notes,
          start: start.toISOString(),
          timeZone: "Europe/Madrid",
        },
        { resourceId: withNuria ? nuria.id : undefined },
      ),
    );
  }
  // One cancelled by the salon, so the "Canceladas" tab has something.
  const toCancel = created.at(-1);
  if (toCancel)
    await booking().cancelByTenant(
      context,
      toCancel.id,
      "La peluquera está de baja ese día",
    );

  // Carmen phoned: the team books Thor's bath for the next free morning.
  const [carmen] = await contacts.list(tenant.id, { search: "Carmen" });
  if (carmen) {
    const slots = await booking().slots(
      context,
      { ...bigBath, minNoticeMinutes: 24 * 60 },
      from,
      to,
    );
    const start = slots[4];
    if (start)
      await booking().bookByStaff(context, {
        eventTypeId: bigBath.id,
        start: start.toISOString(),
        contactId: carmen.id,
        internalNote: "Llamó por teléfono. Descontar un baño del bono.",
        notifyAttendee: false,
      });
  }

  // Past visits: the booking flow only accepts future times, so these go
  // straight to the table (local demo data only), with the team's notes.
  const past = async (
    email: string,
    type: { id: string; durationMinutes: number },
    visits: { daysAgo: number; note?: string }[],
  ) => {
    const list = await contacts.list(tenant.id, { search: email });
    const contact = list.find((c) => c.email === email);
    if (!contact) return [];
    const ids = [];
    for (const { daysAgo, note } of visits) {
      const start = new Date(Date.now() - daysAgo * DAY_MS);
      start.setUTCHours(9, 0, 0, 0);
      const id = crypto.randomUUID();
      await db()
        .insert(bookings)
        .values({
          id,
          tenantId: tenant.id,
          // The first resource (Rocío) has the business's id.
          resourceId: tenant.id,
          eventTypeId: type.id,
          contactId: contact.id,
          startsAt: start,
          endsAt: new Date(start.getTime() + type.durationMinutes * 60_000),
          status: "confirmed",
          source: "online",
          attendeeName: contact.name,
          attendeeEmail: email,
          attendeePhone: contact.phone,
          attendeeTimeZone: "Europe/Madrid",
          notes: null,
          internalNote: note ?? null,
          manageToken: crypto.randomUUID(),
          createdAt: start,
        });
      ids.push(id);
    }
    return ids;
  };
  await past("andres.molina@example.com", fullCut, [
    { daysAgo: 58, note: "Osito con orejas largas. Kira se portó genial." },
    {
      daysAgo: 30,
      note: "Le quitamos un nudo detrás de la oreja. Recomendado cepillar a diario.",
    },
  ]);
  await past("lucia.fernandez@example.com", smallBath, [
    {
      daysAgo: 12,
      note: "Primer baño de Coco: 40 minutos y muchos premios. Volver en 3 semanas.",
    },
  ]);
  const [missed] = await past("marta.ruiz@example.com", smallBath, [
    { daysAgo: 20 },
  ]);
  if (missed) await booking().markNoShow(context, missed);

  console.log("Grooming demo ready.");
  console.log(`  Business page: /${DEMO.slug}`);
  console.log(
    `  Sign in at /entrar with ${DEMO.email} (password in scripts/seed-dog-grooming.ts)`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
