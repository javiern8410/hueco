import { db } from "@/db";
import { tenants } from "@/db/schema";
import { schedulingRepositoriesContract } from "../application/repositories.contract";
import {
  drizzleActivityRepository,
  drizzleBlockedDataRepository,
  drizzleBookingRepository,
  drizzleBusinessActivityRepository,
  drizzleConsentRepository,
  drizzleContactRepository,
  drizzleEventTypeRepository,
  drizzleResourceRepository,
  drizzleScheduleRepository,
} from "./drizzle-repositories";

// Needs DATABASE_URL and migrations applied (pnpm test:int).
schedulingRepositoriesContract("drizzle/postgres", async () => ({
  eventTypes: drizzleEventTypeRepository,
  schedules: drizzleScheduleRepository,
  resources: drizzleResourceRepository,
  bookings: drizzleBookingRepository,
  contacts: drizzleContactRepository,
  activity: drizzleActivityRepository,
  businessActivity: drizzleBusinessActivityRepository,
  consents: drizzleConsentRepository,
  blocked: drizzleBlockedDataRepository,
  async createTenant() {
    const id = crypto.randomUUID();
    await db()
      .insert(tenants)
      .values({
        id,
        name: "Test",
        slug: `t-${id}`,
        brandColor: "#3450B0",
        timeZone: "Europe/Madrid",
        createdAt: new Date(),
      });
    return id;
  },
}));
