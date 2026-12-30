import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { TenantBand, TenantFooter } from "@/components/tenant-header";
import { TenantTheme } from "@/components/tenant-theme";
import { dayChip, formatClock, formatLongDate } from "@/lib/format";
import { partsOfDay } from "@/lib/parts-of-day";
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
      <div className="card space-y-3 p-5 shadow-md md:p-6">
        <h2 className="text-2xl">Ya no se puede cambiar online</h2>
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

    const parts = partsOfDay(times, tz);
    body = (
      <div className="card space-y-6 p-4 shadow-md md:p-6">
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
              <h2 id="dias" className="mb-3 font-display text-lg font-bold">
                Elige el día
              </h2>
              <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
                {shown.map((date) => {
                  const first = byDate.get(date)?.[0] ?? now;
                  const picked = date === day;
                  const chip = dayChip(first, tz);
                  return (
                    <li key={date} className="shrink-0">
                      <Link
                        href={href({ dia: date, hora: undefined })}
                        aria-current={picked ? "date" : undefined}
                        className={`relative flex h-16 w-14 flex-col items-center justify-center rounded-2xl text-sm transition ${picked ? "tenant-picked" : "border border-line bg-surface hover:border-[var(--tenant)]"}`}
                      >
                        <span aria-hidden="true" className="capitalize">
                          {chip.weekday}
                        </span>
                        <span
                          aria-hidden="true"
                          className="font-display text-xl font-bold tabular-nums"
                        >
                          {chip.day}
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
            <section aria-labelledby="horas" className="space-y-4">
              <h2 id="horas" className="font-display text-lg font-bold">
                Elige la hora
              </h2>
              {parts.map((part) => (
                <div key={part.label}>
                  <h3 className="mb-2 text-sm font-semibold text-ink-soft">
                    {part.label}
                  </h3>
                  <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {part.slots.map((slot) => (
                      <li key={slot.toISOString()}>
                        <Link
                          href={href({ hora: slot.toISOString() })}
                          className="flex min-h-12 items-center justify-center rounded-xl border border-line bg-surface font-semibold tabular-nums transition hover:border-[var(--tenant)] hover:bg-[color-mix(in_srgb,var(--tenant)_8%,transparent)]"
                        >
                          {formatClock(slot, tz)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <p className="hint">Horas en hora peninsular.</p>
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
      <TenantBand tenant={tenant} width="max-w-xl">
        <h1 className="animate-enter mt-5 text-3xl md:text-4xl">
          Cambiar la hora
        </h1>
        <p className="animate-enter mt-3" style={{ animationDelay: "0.06s" }}>
          {eventType.title}. Ahora:{" "}
          <span className="inline-block font-semibold first-letter:uppercase">
            {formatLongDate(booking.startsAt, tz)}, a las{" "}
            {formatClock(booking.startsAt, tz)}
          </span>
        </p>
      </TenantBand>
      <main className="relative mx-auto -mt-10 w-full max-w-xl flex-1 px-3 pb-10 md:px-6">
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
