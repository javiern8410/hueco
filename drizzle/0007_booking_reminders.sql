ALTER TABLE "bookings" ADD COLUMN "reminder_sent_for" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "reminders_enabled" boolean DEFAULT true NOT NULL;