import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

// ─── Identity: tables required by Better Auth (src/auth/server.ts) ──────────

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("account_user_id_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

// ─── Tenancy (src/modules/tenancy) ──────────────────────────────────────────

export const tenants = pgTable("tenants", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  brandColor: text("brand_color").notNull(),
  logoUrl: text("logo_url"),
  timeZone: text("time_zone").notNull(),
  welcomeMessage: text("welcome_message"),
  notifyEmail: text("notify_email"),
  /** How many days ahead the team can book from the panel. */
  panelMaxDaysAhead: integer("panel_max_days_ahead").notNull().default(90),
  /** Email clients a reminder the day before their booking. */
  remindersEnabled: boolean("reminders_enabled").notNull().default(true),
  /** With several resources, clients pick one on the booking page. */
  clientsChooseResource: boolean("clients_choose_resource")
    .notNull()
    .default(true),
  // Who answers for the clients' data (RGPD art. 13, LSSI-CE art. 10). Null
  // until the owner fills it in; until then nothing of a client is processed.
  legalName: text("legal_name"),
  taxId: text("tax_id"),
  legalAddress: text("legal_address"),
  privacyEmail: text("privacy_email"),
  /** Company register or professional body details, when they apply. */
  legalExtra: text("legal_extra"),
  /** Data protection officer, when there is one. */
  dpoContact: text("dpo_contact"),
  // The data processing contract in force (every acceptance: tenant_contracts).
  contractVersion: text("contract_version"),
  contractAcceptedAt: timestamp("contract_accepted_at", { withTimezone: true }),
  contractAcceptedBy: text("contract_accepted_by"),
  /** Months without bookings after which a client's data is erased. */
  retentionMonths: integer("retention_months").notNull().default(36),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});

export const memberships = pgTable(
  "memberships",
  {
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["owner", "admin", "member"] }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.tenantId, table.userId] }),
    // One business per user for now: also stops two onboardings at once.
    uniqueIndex("memberships_user_id_key").on(table.userId),
  ],
);

/**
 * People a business asked to join its panel. Deleted when accepted or
 * cancelled, and by the daily clean-up once expired. The link's secret is
 * stored only as a SHA-256 hash.
 */
export const tenantInvitations = pgTable(
  "tenant_invitations",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role", { enum: ["admin", "member"] }).notNull(),
    tokenHash: text("token_hash").notNull(),
    invitedByName: text("invited_by_name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("tenant_invitations_tenant_email_key").on(
      table.tenantId,
      table.email,
    ),
    index("tenant_invitations_email_idx").on(table.email),
  ],
);

/**
 * Proof of each contract acceptance (RGPD art. 28) and history of the legal
 * data and retention period. Append-only.
 */
export const tenantContracts = pgTable(
  "tenant_contracts",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    version: text("version").notNull(),
    legalName: text("legal_name").notNull(),
    taxId: text("tax_id").notNull(),
    legalAddress: text("legal_address").notNull(),
    /** The whole text accepted. Null: only the data changed. */
    text: text("text"),
    retentionMonths: integer("retention_months").notNull(),
    acceptedByUserId: text("accepted_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    acceptedBy: text("accepted_by").notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("tenant_contracts_tenant_idx").on(table.tenantId)],
);

/** Served from our own domain, so a visitor's IP never reaches a third party. */
export const tenantLogos = pgTable("tenant_logos", {
  tenantId: text("tenant_id")
    .primaryKey()
    .references(() => tenants.id, { onDelete: "cascade" }),
  mime: text("mime").notNull(),
  data: bytea("data").notNull(),
  updatedAt: updatedAt(),
});

// ─── Scheduling (src/modules/scheduling) ────────────────────────────────────
// Every table carries tenant_id and every query filters by it.

export const eventTypes = pgTable(
  "event_types",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    description: text("description"),
    /** Total price with taxes, or how it is worked out (RDL 1/2007 art. 97). */
    price: text("price"),
    durationMinutes: integer("duration_minutes").notNull(),
    locationType: text("location_type", {
      enum: ["in_person", "phone", "video", "custom"],
    }).notNull(),
    locationValue: text("location_value"),
    bufferBeforeMinutes: integer("buffer_before_minutes").notNull().default(0),
    bufferAfterMinutes: integer("buffer_after_minutes").notNull().default(0),
    minNoticeMinutes: integer("min_notice_minutes").notNull().default(0),
    maxDaysAhead: integer("max_days_ahead").notNull().default(60),
    slotIntervalMinutes: integer("slot_interval_minutes"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("event_types_tenant_slug_idx").on(table.tenantId, table.slug),
    // Target of the tenant-checked foreign key in event_type_resources.
    uniqueIndex("event_types_tenant_id_idx").on(table.tenantId, table.id),
  ],
);

export type ScheduleDays = { start: number; end: number }[][];

export const schedules = pgTable("schedules", {
  tenantId: text("tenant_id")
    .primaryKey()
    .references(() => tenants.id, { onDelete: "cascade" }),
  timeZone: text("time_zone").notNull(),
  days: jsonb("days").$type<ScheduleDays>().notNull(),
  updatedAt: updatedAt(),
});

/**
 * Days with other hours than the week: closed or open differently. Two
 * periods of one business never share a day (exclusion constraint, 0011).
 */
export const scheduleExceptions = pgTable(
  "schedule_exceptions",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    startsOn: date("starts_on", { mode: "string" }).notNull(),
    endsOn: date("ends_on", { mode: "string" }).notNull(),
    // Opening ranges in local minutes; empty means closed.
    ranges: jsonb("ranges").$type<{ start: number; end: number }[]>().notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("schedule_exceptions_tenant_idx").on(table.tenantId, table.endsOn),
  ],
);

export const contacts = pgTable(
  "contacts",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    // Null for clients added by hand with only a phone. The unique index
    // below still allows many nulls (Postgres treats NULLs as distinct).
    email: text("email"),
    name: text("name").notNull(),
    phone: text("phone"),
    notes: text("notes"),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    // Consent to marketing emails (LSSI-CE art. 21), apart from booking notices.
    marketingConsent: boolean("marketing_consent").notNull().default(false),
    marketingConsentAt: timestamp("marketing_consent_at", {
      withTimezone: true,
    }),
    // online: when booking; panel: through the team; email: their own link.
    marketingConsentSource: text("marketing_consent_source", {
      enum: ["online", "panel", "email"],
    }),
    /** Set while its use is limited (RGPD art. 18): kept, but not used. */
    restrictedAt: timestamp("restricted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("contacts_tenant_email_idx").on(table.tenantId, table.email),
  ],
);

/**
 * What was done to the business as a whole (erasing a card, exporting), and
 * who did it. Holds no client data, so it stays when a card is erased.
 */
export const businessActivity = pgTable(
  "business_activity",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    // Null when the daily clean-up did it.
    actorUserId: text("actor_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    actorName: text("actor_name"),
    action: text("action").notNull(),
    detail: text("detail"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("business_activity_tenant_idx").on(table.tenantId, table.createdAt),
  ],
);

/**
 * What happened to a client's card and bookings, and who did it. Deleted with
 * the card (it holds personal data), so an erased client leaves no trace here.
 */
export const contactActivity = pgTable(
  "contact_activity",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    contactId: text("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    // Null when the client did it (online booking or cancellation).
    actorUserId: text("actor_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    // Kept as written then, so the log still reads well if the user leaves.
    actorName: text("actor_name"),
    action: text("action").notNull(),
    detail: text("detail"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("contact_activity_contact_idx").on(
      table.tenantId,
      table.contactId,
      table.createdAt,
    ),
  ],
);

/**
 * Proof of consent to marketing emails (RGPD art. 7.1): what was asked, with
 * which words, and what the client answered. Append-only while the card lives.
 */
export const consentEvents = pgTable(
  "consent_events",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    contactId: text("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    kind: text("kind", {
      enum: ["requested", "confirmed", "withdrawn"],
    }).notNull(),
    source: text("source", { enum: ["online", "panel", "email"] }).notNull(),
    /** The exact words the client was shown. */
    text: text("text"),
    /** The address the consent is for. */
    email: text("email"),
    /** Secret of the confirm / unsubscribe link. Only on "requested". */
    token: text("token").unique(),
    actorName: text("actor_name"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("consent_events_contact_idx").on(table.tenantId, table.contactId),
  ],
);

/**
 * Blocked data (LOPDGDD art. 32): what was erased or corrected, sealed, out of
 * reach of the app, only for judges and authorities until destroy_at.
 */
export const blockedRecords = pgTable(
  "blocked_records",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    reason: text("reason", {
      enum: ["erasure", "rectification", "merge", "retention"],
    }).notNull(),
    /** AES-256-GCM (src/lib/sealed.ts). Read only with scripts/open-blocked.ts. */
    payload: text("payload").notNull(),
    blockedAt: timestamp("blocked_at", { withTimezone: true }).notNull(),
    destroyAt: timestamp("destroy_at", { withTimezone: true }).notNull(),
    /** Why its destruction is on hold (an open claim). Null: not held. */
    holdReason: text("hold_reason"),
  },
  (table) => [
    index("blocked_records_tenant_idx").on(table.tenantId),
    index("blocked_records_destroy_idx").on(table.destroyAt),
  ],
);

/** Who opened blocked data, when and why. Written by scripts/open-blocked.ts. */
export const blockedAccessLog = pgTable("blocked_access_log", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  recordIds: text("record_ids").array().notNull(),
  who: text("who").notNull(),
  reason: text("reason").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});

/**
 * Limits against abuse (bookings, sign-in). Keyed hashes that change every
 * day, never the IP or email. Deleted after a day.
 */
export const attempts = pgTable(
  "attempts",
  {
    id: text("id").primaryKey(),
    key: text("key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("attempts_key_idx").on(table.key, table.createdAt)],
);

/**
 * A chair, table or professional with its own agenda. Bookings never overlap
 * on one resource (exclusion constraint, 0013). A business's first resource
 * has the business's id, so creating it twice is a no-op.
 */
export const resources = pgTable(
  "resources",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    // The name clients may see: "Lucía", "Sillón 2". Personal data of the
    // business's staff when it is a person (docs/privacidad.md).
    name: text("name").notNull(),
    kind: text("kind", { enum: ["person", "station"] }).notNull(),
    position: integer("position").notNull().default(0),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("resources_tenant_idx").on(table.tenantId, table.position),
    // Target of the tenant-checked foreign keys below.
    uniqueIndex("resources_tenant_id_idx").on(table.tenantId, table.id),
  ],
);

/** A resource's own weekly hours, inside the business's. None: the business's. */
export const resourceSchedules = pgTable(
  "resource_schedules",
  {
    resourceId: text("resource_id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    days: jsonb("days").$type<ScheduleDays>().notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.resourceId],
      foreignColumns: [resources.tenantId, resources.id],
    }).onDelete("cascade"),
  ],
);

/** Whole days a resource does not work (holidays, a day off). */
export const resourceTimeOff = pgTable(
  "resource_time_off",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    resourceId: text("resource_id").notNull(),
    startsOn: date("starts_on", { mode: "string" }).notNull(),
    endsOn: date("ends_on", { mode: "string" }).notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("resource_time_off_tenant_idx").on(table.tenantId, table.endsOn),
    foreignKey({
      columns: [table.tenantId, table.resourceId],
      foreignColumns: [resources.tenantId, resources.id],
    }).onDelete("cascade"),
  ],
);

/**
 * Which services a resource does. A resource with no rows does them all (the
 * default), so a new service is offered by every such resource.
 */
export const eventTypeResources = pgTable(
  "event_type_resources",
  {
    tenantId: text("tenant_id").notNull(),
    eventTypeId: text("event_type_id").notNull(),
    resourceId: text("resource_id").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.eventTypeId, table.resourceId] }),
    index("event_type_resources_tenant_idx").on(table.tenantId),
    foreignKey({
      columns: [table.tenantId, table.eventTypeId],
      foreignColumns: [eventTypes.tenantId, eventTypes.id],
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.tenantId, table.resourceId],
      foreignColumns: [resources.tenantId, resources.id],
    }).onDelete("cascade"),
  ],
);

export const bookings = pgTable(
  "bookings",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    eventTypeId: text("event_type_id")
      .notNull()
      .references(() => eventTypes.id, { onDelete: "restrict" }),
    // Who or where. Checked against the tenant by the foreign key below.
    resourceId: text("resource_id").notNull(),
    // The client picked this resource: changing the time keeps it.
    resourceRequested: boolean("resource_requested").notNull().default(false),
    contactId: text("contact_id").references(() => contacts.id, {
      onDelete: "set null",
    }),
    // Set when the client was erased. While the sealed copy exists the booking
    // can still be tied to them, so both are destroyed together.
    blockedRecordId: text("blocked_record_id").references(
      () => blockedRecords.id,
      { onDelete: "cascade" },
    ),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    // no_show: a past booking the client did not come to (set from the panel).
    status: text("status", {
      enum: ["confirmed", "cancelled", "no_show"],
    }).notNull(),
    // online: booked by the client on the public page; panel: by the team.
    source: text("source", { enum: ["online", "panel"] })
      .notNull()
      .default("online"),
    attendeeName: text("attendee_name").notNull(),
    // Null when the team books a client they only have a phone number for.
    attendeeEmail: text("attendee_email"),
    attendeePhone: text("attendee_phone"),
    attendeeTimeZone: text("attendee_time_zone").notNull(),
    notes: text("notes"),
    /** The team's own note (what was done in the session). Never sent to the client. */
    internalNote: text("internal_note"),
    manageToken: text("manage_token").notNull(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelReason: text("cancel_reason"),
    /** The start time a reminder was sent for: moving the booking sends another. */
    reminderSentFor: timestamp("reminder_sent_for", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("bookings_tenant_starts_at_idx").on(table.tenantId, table.startsAt),
    index("bookings_contact_idx").on(table.contactId),
    index("bookings_resource_starts_at_idx").on(
      table.resourceId,
      table.startsAt,
    ),
    foreignKey({
      columns: [table.tenantId, table.resourceId],
      foreignColumns: [resources.tenantId, resources.id],
    }).onDelete("restrict"),
    // The no-overlap rule (per resource) is an exclusion constraint added by
    // hand in drizzle/0013_bookings_no_overlap_per_resource.sql (Drizzle
    // cannot express it).
    index("bookings_confirmed_idx")
      .on(table.tenantId)
      .where(sql`${table.status} = 'confirmed'`),
  ],
);
