ALTER TABLE "bookings" ADD COLUMN "resource_requested" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "clients_choose_resource" boolean DEFAULT true NOT NULL;