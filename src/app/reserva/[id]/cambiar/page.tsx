import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { TenantFooter, TenantHeader } from "@/components/tenant-header";
import { TenantTheme } from "@/components/tenant-theme";
import {
  formatClock,
  formatLongDate,
  formatShortDay,
  timeZoneLabel,
} from "@/lib/format";
import {
  addDays,
  attendeeCanChange,
  booking as bookings,
  groupSlotsByDate,
  startOfDay,
  zonedParts,
} from "@/modules/scheduling";
import { bookingForAttendee } from "../data";
import { ConfirmChange } from "./confirm-change";

export const metadata: Metadata = {
  title: "Cambiar la hora",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

/** Days with free times shown at once; "Más días" shows the next ones. */
const DAYS_SHOWN = 14;

async function ChangeTime({
  params,
  searchParams,
}: PageProps<"/reserva/[id]/cambiar">) {
  await connection();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const token = typeof query.t === "string" ? query.t : undefined;
  const { booking, tenant, eventType, ctx } = await bookingForAttendee(
    id,
    token,
  );
  const tz = booking.attendeeTimeZone;
  const back = `/reserva/${booking.id}?t=${encodeURIComponent(booking.manageToken)}`;
  const now = new Date();
  const changeable =
    eventType.active &&
    Boolean(eventType.price) &&
    attendeeCanChange(booking, eventType.minNoticeMinutes, now);

  let body: React.ReactNode;
  if (!changeable) {
    body = (
      <div className="card space-y-3 p-6">
        <h1 className="text-2xl">Ya no se puede cambiar online</h1>
        <p>Para cambiar esta cita, escribe o llama a {tenant.name}.</p>
        <Link href={back} className="btn btn-secondary self-start">
          Volver a la cita
        </Link>
      </div>
    );
  } else {
    const today = zonedParts(now, tz).date;
    const slots = await bookings().attendeeSlots(
      ctx,
      eventType,
      startOfDay(today, tz),
      startOfDay(addDays(today, eventType.maxDaysAhead + 1), tz),
      booking.id,
    );
    const byDate = groupSlotsByDate(
      slots.filter((s) => s.getTime() !== booking.startsAt.getTime()),
      tz,
    );
    const dates = [...byDate.keys()];
    const one = (key: string) =>
      typeof query[key] === "string" ? (query[key] as string) : undefined;
    const from = Math.max(0, dates.indexOf(one("desde") ?? ""));
    const shown = dates.slice(from, from + DAYS_SHOWN);
    const day = shown.includes(one("dia") ?? "") ? one("dia") : shown[0];
    const times = day ? (byDate.get(day) ?? []) : [];
    const chosen = times.find((s) => s.toISOString() === one("hora"));
    const href = (changes: Record<string, string | undefined>) => {
      const next = new URLSearchParams({ t: booking.manageToken });
      if (shown[0]) next.set("desde", shown[0]);
      if (day) next.set("dia", day);
      for (const [key, value] of Object.entries(changes))
        if (value === undefined) next.delete(key);
        else next.set(key, value);
      return `/reserva/${booking.id}/cambiar?${next.toString()}`;
    };

    body = (
      <div className="card space-y-5 p-5 sm:p-6">
        <div>
          <h1 className="text-2xl">Cambiar la hora</h1>
          <p className="mt-1 text-ink-soft">
            {eventType.title}. Ahora:{" "}
            <span className="inline-block first-letter:uppercase">
              {formatLongDate(booking.startsAt, tz)}
            </span>
            , a las {formatClock(booking.startsAt, tz)}.
          </p>
        </div>
        {chosen ? (
          <ConfirmChange
            id={booking.id}
            token={booking.manageToken}
            start={chosen.toISOString()}
            label={`${formatLongDate(chosen, tz)}, a las ${formatClock(chosen, tz)}`}
            otherHref={href({ hora: undefined })}
          />
        ) : shown.length === 0 ? (
          <p>
            No quedan horas libres en las próximas semanas. Escribe o llama a{" "}
            {tenant.name}.
          </p>
        ) : (
          <>
            <section aria-labelledby="dias">
              <h2 id="dias" className="mb-2 text-sm font-semibold">
                Elige el día
              </h2>
              <ul className="flex flex-wrap gap-2">
                {shown.map((date) => {
                  const first = byDate.get(date)?.[0] ?? now;
                  return (
                    <li key={date}>
                      <Link
                        href={href({ dia: date, hora: undefined })}
                        aria-current={date === day ? "date" : undefined}
                        className="btn btn-secondary btn-sm first-letter:uppercase"
                        style={
                          date === day
                            ? {
                                background: "var(--tenant)",
                                borderColor: "var(--tenant)",
                                color: "var(--tenant-text)",
                              }
                            : undefined
                        }
                      >
                        <span aria-hidden="true">
                          {formatShortDay(first, tz)}
                        </span>
                        <span className="sr-only">
                          {formatLongDate(first, tz)}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {dates.length > from + DAYS_SHOWN ? (
                <Link
                  href={href({
                    desde: dates[from + DAYS_SHOWN],
                    dia: undefined,
                    hora: undefined,
                  })}
                  className="link mt-3 inline-block text-sm"
                >
                  Más días
                </Link>
              ) : null}
            </section>
            <section aria-labelledby="horas">
              <h2 id="horas" className="mb-2 text-sm font-semibold">
                Elige la hora
              </h2>
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {times.map((slot) => (
                  <li key={slot.toISOString()}>
                    <Link
                      href={href({ hora: slot.toISOString() })}
                      className="btn btn-secondary w-full tabular-nums hover:border-[var(--tenant)]"
                    >
                      {formatClock(slot, tz)}
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="hint mt-2">{timeZoneLabel(tz, now)}</p>
            </section>
          </>
        )}
        <p className="border-t border-line pt-4 text-sm">
          <Link href={back} className="link">
            Volver a la cita sin cambiarla
          </Link>
        </p>
      </div>
    );
  }

  return (
    <TenantTheme color={tenant.brandColor} className="flex flex-1 flex-col">
      <div className="h-2" style={{ background: "var(--tenant)" }} />
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-6">
          <TenantHeader tenant={tenant} />
        </div>
        {body}
      </main>
      <TenantFooter tenant={tenant} />
    </TenantTheme>
  );
}

export default function Page(props: PageProps<"/reserva/[id]/cambiar">) {
  return (
    <Suspense fallback={<main className="flex-1" />}>
      <ChangeTime {...props} />
    </Suspense>
  );
}
