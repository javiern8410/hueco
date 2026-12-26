import "server-only";
import { notFound } from "next/navigation";
import { tenantContext } from "@/lib/tenant-context";
import {
  BookingNotFoundError,
  booking,
  eventTypes,
} from "@/modules/scheduling";
import { tenants } from "@/modules/tenancy";

/** Booking + service + business for the attendee's manage link, or 404. */
export async function bookingForAttendee(
  id: string,
  token: string | undefined,
) {
  if (!token) notFound();
  try {
    const found = await booking().findByToken(id, token);
    const tenant = await tenants.byId(found.tenantId);
    const eventType = await eventTypes.get(tenant.id, found.eventTypeId);
    const ctx = await tenantContext(tenant);
    return {
      booking: found,
      tenant,
      eventType,
      ctx,
      /** "con Lucía", when the business tells clients who attends them. */
      withWhom: await booking().withWhom(ctx, found),
    };
  } catch (error) {
    if (error instanceof BookingNotFoundError) notFound();
    throw error;
  }
}
