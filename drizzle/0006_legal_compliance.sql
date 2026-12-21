CREATE TABLE "attempts" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "blocked_access_log" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"record_ids" text[] NOT NULL,
	"who" text NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "blocked_records" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"reason" text NOT NULL,
	"payload" text NOT NULL,
	"blocked_at" timestamp with time zone NOT NULL,
	"destroy_at" timestamp with time zone NOT NULL,
	"hold_reason" text
);
--> statement-breakpoint
CREATE TABLE "consent_events" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"contact_id" text NOT NULL,
	"kind" text NOT NULL,
	"source" text NOT NULL,
	"text" text,
	"email" text,
	"token" text,
	"actor_name" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "consent_events_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "tenant_contracts" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"version" text NOT NULL,
	"legal_name" text NOT NULL,
	"tax_id" text NOT NULL,
	"legal_address" text NOT NULL,
	"text" text,
	"retention_months" integer NOT NULL,
	"accepted_by_user_id" text,
	"accepted_by" text NOT NULL,
	"accepted_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tenant_logos" (
	"tenant_id" text PRIMARY KEY NOT NULL,
	"mime" text NOT NULL,
	"data" "bytea" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "blocked_record_id" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "restricted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "event_types" ADD COLUMN "price" text;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "legal_name" text;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "tax_id" text;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "legal_address" text;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "privacy_email" text;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "legal_extra" text;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "dpo_contact" text;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "contract_version" text;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "contract_accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "contract_accepted_by" text;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "retention_months" integer DEFAULT 36 NOT NULL;--> statement-breakpoint
ALTER TABLE "blocked_access_log" ADD CONSTRAINT "blocked_access_log_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blocked_records" ADD CONSTRAINT "blocked_records_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_events" ADD CONSTRAINT "consent_events_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_events" ADD CONSTRAINT "consent_events_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_contracts" ADD CONSTRAINT "tenant_contracts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_contracts" ADD CONSTRAINT "tenant_contracts_accepted_by_user_id_user_id_fk" FOREIGN KEY ("accepted_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_logos" ADD CONSTRAINT "tenant_logos_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attempts_key_idx" ON "attempts" USING btree ("key","created_at");--> statement-breakpoint
CREATE INDEX "blocked_records_tenant_idx" ON "blocked_records" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "blocked_records_destroy_idx" ON "blocked_records" USING btree ("destroy_at");--> statement-breakpoint
CREATE INDEX "consent_events_contact_idx" ON "consent_events" USING btree ("tenant_id","contact_id");--> statement-breakpoint
CREATE INDEX "tenant_contracts_tenant_idx" ON "tenant_contracts" USING btree ("tenant_id");--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_blocked_record_id_blocked_records_id_fk" FOREIGN KEY ("blocked_record_id") REFERENCES "public"."blocked_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Permissions recorded before the text and the confirmation were kept cannot be proved.
UPDATE "contacts" SET "marketing_consent" = false, "marketing_consent_at" = NULL, "marketing_consent_source" = NULL;
