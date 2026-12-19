-- One calendar per tenant: two confirmed bookings of the same tenant can never
-- overlap, even when two people book the same slot at the same instant.
-- The adapter maps the violation (SQLSTATE 23P01) to SlotUnavailableError.
-- Drizzle cannot express exclusion constraints, so this migration is hand-written.
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_no_overlap"
  EXCLUDE USING gist ("tenant_id" WITH =, tstzrange("starts_at", "ends_at", '[)') WITH &&)
  WHERE ("status" = 'confirmed');--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_valid_range" CHECK ("ends_at" > "starts_at");
