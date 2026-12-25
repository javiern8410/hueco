-- Resources (chairs, tables, professionals): see docs/recursos.md.
-- Hand-ordered after drizzle-kit generate: the unique indexes come before the
-- tenant-checked foreign keys that point at them, and bookings.resource_id is
-- filled before it becomes NOT NULL.
CREATE TABLE "resources" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);--> statement-breakpoint
CREATE TABLE "event_type_resources" (
	"tenant_id" text NOT NULL,
	"event_type_id" text NOT NULL,
	"resource_id" text NOT NULL,
	CONSTRAINT "event_type_resources_event_type_id_resource_id_pk" PRIMARY KEY("event_type_id","resource_id")
);--> statement-breakpoint
CREATE TABLE "resource_schedules" (
	"resource_id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"days" jsonb NOT NULL
);--> statement-breakpoint
CREATE TABLE "resource_time_off" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"resource_id" text NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"note" text,
	"created_at" timestamp with time zone NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX "resources_tenant_id_idx" ON "resources" USING btree ("tenant_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "event_types_tenant_id_idx" ON "event_types" USING btree ("tenant_id","id");--> statement-breakpoint
-- Data: every business gets one resource with the business's own id, so the
-- app's "first resource" insert is a no-op for it. It has no hours of its own
-- (it follows the business's) and every booking moves to it.
INSERT INTO "resources" ("id", "tenant_id", "name", "kind", "position", "active", "created_at")
  SELECT "id", "id", 'Puesto 1', 'station', 0, true, now() FROM "tenants";--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "resource_id" text;--> statement-breakpoint
UPDATE "bookings" SET "resource_id" = "tenant_id";--> statement-breakpoint
ALTER TABLE "bookings" ALTER COLUMN "resource_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "event_type_resources" ADD CONSTRAINT "event_type_resources_tenant_id_event_type_id_event_types_tenant_id_id_fk" FOREIGN KEY ("tenant_id","event_type_id") REFERENCES "public"."event_types"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_type_resources" ADD CONSTRAINT "event_type_resources_tenant_id_resource_id_resources_tenant_id_id_fk" FOREIGN KEY ("tenant_id","resource_id") REFERENCES "public"."resources"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_schedules" ADD CONSTRAINT "resource_schedules_tenant_id_resource_id_resources_tenant_id_id_fk" FOREIGN KEY ("tenant_id","resource_id") REFERENCES "public"."resources"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_time_off" ADD CONSTRAINT "resource_time_off_tenant_id_resource_id_resources_tenant_id_id_fk" FOREIGN KEY ("tenant_id","resource_id") REFERENCES "public"."resources"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resources" ADD CONSTRAINT "resources_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_type_resources_tenant_idx" ON "event_type_resources" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "resource_time_off_tenant_idx" ON "resource_time_off" USING btree ("tenant_id","ends_on");--> statement-breakpoint
CREATE INDEX "resources_tenant_idx" ON "resources" USING btree ("tenant_id","position");--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tenant_id_resource_id_resources_tenant_id_id_fk" FOREIGN KEY ("tenant_id","resource_id") REFERENCES "public"."resources"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bookings_resource_starts_at_idx" ON "bookings" USING btree ("resource_id","starts_at");
