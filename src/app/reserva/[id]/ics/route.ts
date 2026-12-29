import { buildIcs, describeLocation } from "@/modules/scheduling";
import { bookingForAttendee } from "../data";

// "Add to calendar": an .ics file any calendar app understands.
export async function GET(
  request: Request,
  { params }: RouteContext<"/reserva/[id]/ics">,
) {
  const { id } = await params;
  const token = new URL(request.url).searchParams.get("t") ?? undefined;
  const { booking, tenant, eventType, withWhom } = await bookingForAttendee(
    id,
    token,
  );
  const body = buildIcs({
    uid: `${booking.id}@guardahora.es`,
    start: booking.startsAt,
    end: booking.endsAt,
    summary: withWhom ? `${eventType.title} ${withWhom}` : eventType.title,
    description: eventType.description,
    location: describeLocation(eventType),
    organizerName: tenant.name,
    cancelled: booking.status === "cancelled",
    now: new Date(),
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="cita-${booking.id.slice(0, 8)}.ics"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
