import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { TenantFooter, TenantHeader } from "@/components/tenant-header";
import { TenantTheme } from "@/components/tenant-theme";
import { formatRange, timeZoneLabel } from "@/lib/format";
import { describeLocation } from "@/modules/scheduling";
import { CancelForm } from "./cancel-form";
import { bookingForAttendee } from "./data";

export const metadata: Metadata = {
  title: "Tu cita",
  // The address is the key to the booking: never send it to another site.
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

async function ManageBooking({
  params,
  searchParams,
}: PageProps<"/reserva/[id]">) {
  await connection();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const token = typeof query.t === "string" ? query.t : undefined;
  const { booking, tenant, eventType } = await bookingForAttendee(id, token);
  const tz = booking.attendeeTimeZone;
  const cancelled = booking.status === "cancelled";
  const past = booking.startsAt <= new Date();
  const location = describeLocation(eventType);

  return (
    <TenantTheme color={tenant.brandColor} className="flex flex-1 flex-col">
      <div className="h-2" style={{ background: "var(--tenant)" }} />
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-6">
          <TenantHeader tenant={tenant} />
        </div>
        <div className="card space-y-4 p-5 sm:p-6">
          <p
            className={`badge ${cancelled ? "badge-danger" : "badge-success"}`}
          >
            {cancelled
              ? "Cancelada"
              : query.nueva
                ? "Reserva confirmada"
                : "Confirmada"}
          </p>
          <h1 className="text-3xl">{eventType.title}</h1>
          <p className="text-lg">
            <span className="inline-block first-letter:uppercase">
              {formatRange(booking.startsAt, booking.endsAt, tz)}
            </span>
            <span className="block text-sm text-ink-soft">
              {timeZoneLabel(tz, booking.startsAt)}
            </span>
          </p>
          {location ? <p>{location}</p> : null}
          <p className="text-sm text-ink-soft">
            A nombre de {booking.attendee.name}
            {booking.attendee.email ? (
              <>
                {" "}
                <span className="break-all">({booking.attendee.email})</span>
              </>
            ) : null}
          </p>
          {booking.cancelReason ? (
            <p className="text-sm">Motivo: {booking.cancelReason}</p>
          ) : null}
          {!cancelled && !past ? (
            <div className="flex flex-col gap-4 border-t border-line pt-4">
              <a
                href={`/reserva/${booking.id}/ics?t=${encodeURIComponent(booking.manageToken)}`}
                className="btn btn-secondary self-start"
              >
                Añadir a mi calendario
              </a>
              <CancelForm id={booking.id} token={booking.manageToken} />
            </div>
          ) : null}
          {cancelled ? (
            <Link
              href={`/${tenant.slug}`}
              className="btn btn-primary self-start"
            >
              Reservar otra cita
            </Link>
          ) : null}
        </div>
        <p className="hint mt-4 text-center">
          Guarda este enlace: es la forma de consultar o cancelar tu cita. Deja
          de funcionar 30 días después.
        </p>
      </main>
      <TenantFooter tenant={tenant} />
    </TenantTheme>
  );
}

export default function Page(props: PageProps<"/reserva/[id]">) {
  return (
    <Suspense fallback={<main className="flex-1" />}>
      <ManageBooking {...props} />
    </Suspense>
  );
}
