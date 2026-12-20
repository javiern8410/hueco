import { sql } from "drizzle-orm";
import {
  boolean,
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
    index("memberships_user_id_idx").on(table.userId),
  ],
);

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
    // online: ticked by the client when booking; panel: recorded by the team.
    marketingConsentSource: text("marketing_consent_source", {
      enum: ["online", "panel"],
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("contacts_tenant_email_idx").on(table.tenantId, table.email),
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
    contactId: text("contact_id").references(() => contacts.id, {
      onDelete: "set null",
    }),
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
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("bookings_tenant_starts_at_idx").on(table.tenantId, table.startsAt),
    index("bookings_contact_idx").on(table.contactId),
    // The no-overlap rule is an exclusion constraint added by hand in
    // drizzle/0001_bookings_no_overlap.sql (Drizzle cannot express it).
    index("bookings_confirmed_idx")
      .on(table.tenantId)
      .where(sql`${table.status} = 'confirmed'`),
  ],
);
