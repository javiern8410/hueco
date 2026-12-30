import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CalendarIcon, CheckIcon, ClockIcon, XIcon } from "@/components/icons";
import { TenantBand, TenantFooter } from "@/components/tenant-header";
import { TenantTheme } from "@/components/tenant-theme";
import { formatClock, formatLongDate } from "@/lib/format";
import { attendeeCanChange, describeLocation } from "@/modules/scheduling";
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
  const { booking, tenant, eventType, withWhom } = await bookingForAttendee(
    id,
    token,
  );
  const tz = booking.attendeeTimeZone;
  const cancelled = booking.status === "cancelled";
  const past = booking.startsAt <= new Date();
  const location = describeLocation(eventType);
  const changeable =
    eventType.active &&
    Boolean(eventType.price) &&
    attendeeCanChange(booking, eventType.minNoticeMinutes, new Date());
  const link = `?t=${encodeURIComponent(booking.manageToken)}`;

  const status = cancelled
    ? "Cancelada"
    : query.nueva
      ? "Reserva confirmada"
      : query.cambiada
        ? "Hora cambiada"
        : "Confirmada";
  const fresh = !cancelled && Boolean(query.nueva || query.cambiada);

  return (
    <TenantTheme color={tenant.brandColor} className="flex flex-1 flex-col">
      <TenantBand tenant={tenant} width="max-w-xl">
        <div className="mt-6 flex items-center gap-3">
          <span
            aria-hidden="true"
            className={`grid size-12 shrink-0 place-items-center rounded-full bg-surface ${fresh ? "animate-pop" : ""} ${cancelled ? "text-danger" : "text-success"}`}
          >
            {cancelled ? (
              <XIcon className="size-6" />
            ) : (
              <CheckIcon className="size-6" strokeWidth={2.6} />
            )}
          </span>
          <p className="font-display text-2xl font-bold md:text-3xl">
            {status}
          </p>
        </div>
        {query.nueva && booking.attendee.email && !cancelled ? (
          <p className="animate-enter mt-3" style={{ animationDelay: "0.1s" }}>
            Te hemos enviado la confirmación a{" "}
            <span className="font-semibold break-all">
              {booking.attendee.email}
            </span>
            .
          </p>
        ) : null}
      </TenantBand>

      <main className="relative mx-auto -mt-10 w-full max-w-xl flex-1 px-3 pb-10 md:px-6">
        <article
          className={`card overflow-hidden shadow-md ${cancelled ? "opacity-80" : ""}`}
        >
          <div className="p-5 md:p-6">
            <h1 className="text-2xl md:text-3xl">{eventType.title}</h1>
            <p
              className={`mt-3 font-display text-5xl font-bold tabular-nums ${cancelled ? "text-ink-soft line-through" : ""}`}
            >
              {formatClock(booking.startsAt, tz)}
            </p>
            <p className="mt-1 text-lg font-semibold">
              <span className="inline-block first-letter:uppercase">
                {formatLongDate(booking.startsAt, tz)}
              </span>
            </p>
            <p className="text-sm text-ink-soft">
              Hasta las {formatClock(booking.endsAt, tz)} · Hora peninsular
            </p>
          </div>
          <dl className="grid gap-3 border-t border-dashed border-line bg-canvas/60 p-5 text-sm md:p-6">
            {withWhom ? (
              <div>
                <dt className="text-ink-soft">Te atiende</dt>
                <dd className="font-semibold first-letter:uppercase">
                  {withWhom.replace(/^con /i, "")}
                </dd>
              </div>
            ) : null}
            {location ? (
              <div>
                <dt className="text-ink-soft">Dónde</dt>
                <dd className="font-semibold">{location}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-ink-soft">A nombre de</dt>
              <dd className="font-semibold">
                {booking.attendee.name}
                {booking.attendee.email ? (
                  <span className="block font-normal break-all text-ink-soft">
                    {booking.attendee.email}
                  </span>
                ) : null}
              </dd>
            </div>
            {booking.cancelReason ? (
              <div>
                <dt className="text-ink-soft">Motivo</dt>
                <dd>{booking.cancelReason}</dd>
              </div>
            ) : null}
          </dl>
        </article>

        {!cancelled && !past ? (
          <section className="card mt-3 flex flex-col gap-4 p-5 shadow-sm md:p-6">
            <div className="grid gap-2 sm:grid-cols-2">
              <a
                href={`/reserva/${booking.id}/ics${link}`}
                className="btn btn-primary w-full gap-2"
              >
                <CalendarIcon className="size-5" />
                Añadir a mi calendario
              </a>
              {changeable ? (
                <Link
                  href={`/reserva/${booking.id}/cambiar${link}`}
                  className="btn btn-secondary w-full gap-2"
                >
                  <ClockIcon className="size-5" />
                  Cambiar la hora
                </Link>
              ) : null}
            </div>
            {changeable ? null : (
              <p className="hint">
                Para cambiar la hora, escribe o llama a {tenant.name}.
              </p>
            )}
            <CancelForm id={booking.id} token={booking.manageToken} />
          </section>
        ) : null}
        {cancelled ? (
          <Link
            href={`/${tenant.slug}`}
            className="btn btn-primary mt-3 w-full"
          >
            Reservar otra cita
          </Link>
        ) : null}
        <p className="hint mt-4 text-center">
          Guarda este enlace: es la forma de consultar, cambiar o cancelar tu
          cita. Deja de funcionar 30 días después.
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
