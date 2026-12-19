import type { Booking } from "@/modules/scheduling";

export type BookingState = "upcoming" | "done" | "no_show" | "cancelled";

/** What a booking is now, for badges and the actions it allows. */
export function statusOf(
  booking: Pick<Booking, "status" | "startsAt">,
  now: Date,
): { key: BookingState; label: string; badge: string } {
  if (booking.status === "cancelled")
    return { key: "cancelled", label: "Cancelada", badge: "badge-muted" };
  if (booking.status === "no_show")
    return { key: "no_show", label: "No vino", badge: "badge-danger" };
  return booking.startsAt > now
    ? { key: "upcoming", label: "Próxima", badge: "badge-success" }
    : { key: "done", label: "Realizada", badge: "badge-muted" };
}
