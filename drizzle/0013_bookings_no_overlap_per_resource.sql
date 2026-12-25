-- One calendar per resource (chair, table, professional): two confirmed
-- bookings of the same resource can never overlap, even when two people book
-- the same slot at the same instant. Two resources of one business can now
-- take bookings at the same time. Replaces the per-tenant rule of 0001; a
-- resource belongs to one tenant (tenant-checked foreign key, 0012).
-- The adapter maps the violation (SQLSTATE 23P01) to SlotUnavailableError.
-- Drizzle cannot express exclusion constraints, so this migration is hand-written.
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_no_overlap_per_resource"
  EXCLUDE USING gist ("resource_id" WITH =, tstzrange("starts_at", "ends_at", '[)') WITH &&)
  WHERE ("status" = 'confirmed');--> statement-breakpoint
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_no_overlap";
