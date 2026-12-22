-- Two periods of one business never share a day, so each day has one set of
-- hours. The adapter maps the violation (SQLSTATE 23P01) to
-- DateExceptionOverlapError. Drizzle cannot express exclusion constraints.
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
ALTER TABLE "schedule_exceptions" ADD CONSTRAINT "schedule_exceptions_no_overlap"
  EXCLUDE USING gist ("tenant_id" WITH =, daterange("starts_on", "ends_on", '[]') WITH &&);--> statement-breakpoint
ALTER TABLE "schedule_exceptions" ADD CONSTRAINT "schedule_exceptions_valid_range" CHECK ("ends_on" >= "starts_on");
