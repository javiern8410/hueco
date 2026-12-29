-- Every business works in peninsular Spanish time (decision of 2026-12-29).
-- Instants are stored in UTC, so only the zone used to show them changes.
UPDATE "tenants" SET "time_zone" = 'Europe/Madrid' WHERE "time_zone" <> 'Europe/Madrid';--> statement-breakpoint
UPDATE "schedules" SET "time_zone" = 'Europe/Madrid' WHERE "time_zone" <> 'Europe/Madrid';--> statement-breakpoint
UPDATE "bookings" SET "attendee_time_zone" = 'Europe/Madrid' WHERE "attendee_time_zone" <> 'Europe/Madrid';
