import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { TenantFooter, TenantHeader } from "@/components/tenant-header";
import { TenantTheme } from "@/components/tenant-theme";
import {
  durationLabel,
  formatClock,
  formatLongDate,
  formatMonth,
} from "@/lib/format";
import { tenantContext } from "@/lib/tenant-context";
import {
  addDays,
  booking,
  consentText,
  describeLocation,
  EventTypeUnavailableError,
  groupSlotsByDate,
  isValidTimeZone,
  type LocalDate,
  weekdayOf,
  whomPhrase,
  zonedParts,
  zonedToUtc,
} from "@/modules/scheduling";
import { tenantBySlug } from "../data";
import { BookingForm } from "./booking-form";
import { TimeZonePicker } from "./time-zone-picker";

type SearchParams = Awaited<PageProps<"/[tenant]/[event]">["searchParams"]>;
const one = (value: SearchParams[string]) =>
  typeof value === "string" ? value : undefined;

/** First instant of a local date (or the first valid minute if midnight is skipped). */
function startOfDay(date: LocalDate, tz: string): Date {
  for (let minute = 0; minute < 180; minute += 30) {
    const instant = zonedToUtc(date, minute, tz);
    if (instant) return instant;
  }
  throw new Error(`No valid start of day for ${date} in ${tz}`);
}

function addMonths(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

const WEEKDAY_HEADERS = ["L", "M", "X", "J", "V", "S", "D"];

async function Booker({
  params,
  searchParams,
}: PageProps<"/[tenant]/[event]">) {
  await connection();
  const [{ tenant: slug, event: eventSlug }, query] = await Promise.all([
    params,
    searchParams,
  ]);
  const tenant = await tenantBySlug(slug);
  const ctx = await tenantContext(tenant);
  const eventType = await booking()
    .activeEventType(ctx, eventSlug)
    .catch((error) => {
      if (error instanceof EventTypeUnavailableError) notFound();
      throw error;
    });

  const tzParam = one(query.tz);
  const tz = tzParam && isValidTimeZone(tzParam) ? tzParam : tenant.timeZone;
  const today = zonedParts(new Date(), tz).date;
  const thisMonth = today.slice(0, 7);
  const monthParam = one(query.mes);
  const month =
    monthParam && /^\d{4}-\d{2}$/.test(monthParam) && monthParam >= thisMonth
      ? monthParam
      : thisMonth;
  const monthStart = `${month}-01`;
  const nextMonthStart = `${addMonths(month, 1)}-01`;

  // "¿Con quién?": only when the business asks and several do the service.
  const choices = await booking().choices(ctx, eventType);
  const conParam = one(query.con);
  const picked = choices.find((r) => r.id === conParam);
  const slots = await booking().slots(
    ctx,
    eventType,
    startOfDay(monthStart, tz),
    startOfDay(nextMonthStart, tz),
    picked?.id,
  );
  const byDate = groupSlotsByDate(slots, tz);
  const dateParam = one(query.dia);
  const selected =
    dateParam && byDate.has(dateParam) ? dateParam : [...byDate.keys()][0];
  const daySlots = selected ? (byDate.get(selected) ?? []) : [];
  const slotParam = one(query.hora);
  const chosen = daySlots.find((s) => s.toISOString() === slotParam);

  const base = `/${tenant.slug}/${eventType.slug}`;
  const href = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams({
      tz,
      mes: month,
      ...(selected ? { dia: selected } : {}),
      ...(picked ? { con: picked.id } : {}),
    });
    for (const [key, value] of Object.entries(changes)) {
      if (value === undefined) next.delete(key);
      else next.set(key, value);
    }
    return `${base}?${next.toString()}`;
  };

  // Calendar grid, weeks starting on Monday.
  const lead = (weekdayOf(monthStart) + 6) % 7;
  const days: LocalDate[] = [];
  for (let d = monthStart; d < nextMonthStart; d = addDays(d, 1)) days.push(d);
  const monthLabel = formatMonth(startOfDay(`${month}-15`, tz), tz);
  const location = describeLocation(eventType);

  return (
    <div className="grid gap-6 md:grid-cols-[18rem_1fr]">
      <aside className="card h-fit space-y-3 p-5">
        <TenantHeader tenant={tenant} />
        <h1 className="text-2xl">{eventType.title}</h1>
        <p className="text-ink-soft">
          {durationLabel(eventType.durationMinutes)}
          <br />
          {eventType.price}
          {location ? (
            <>
              <br />
              {location}
            </>
          ) : null}
        </p>
        {eventType.description ? (
          <p className="whitespace-pre-line text-sm">{eventType.description}</p>
        ) : null}
        {chosen ? (
          <p className="tenant-tint rounded-lg p-3 text-sm font-semibold">
            <span className="inline-block first-letter:uppercase">
              {formatLongDate(chosen, tz)}
            </span>
            , a las {formatClock(chosen, tz)}
            {picked ? (
              <>
                <br />
                <span className="first-letter:uppercase inline-block">
                  {whomPhrase(picked)}
                </span>
              </>
            ) : null}
          </p>
        ) : null}
      </aside>

      <section className="card p-5">
        {chosen ? (
          <>
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-xl">Tus datos</h2>
              <Link href={href({ hora: undefined })} className="link text-sm">
                Cambiar hora
              </Link>
            </div>
            <BookingForm
              tenant={tenant.slug}
              tenantName={tenant.name}
              consentText={consentText(tenant.name)}
              event={eventType.slug}
              start={chosen.toISOString()}
              timeZone={tz}
              resourceId={picked?.id}
            />
          </>
        ) : (
          <>
            {choices.length > 0 ? (
              <nav aria-labelledby="who" className="mb-6">
                <h2 id="who" className="mb-2 text-xl">
                  ¿Con quién?
                </h2>
                <ul className="flex flex-wrap gap-2">
                  {[null, ...choices].map((r) => {
                    const current = (r?.id ?? null) === (picked?.id ?? null);
                    return (
                      <li key={r?.id ?? "any"}>
                        <Link
                          href={href({
                            con: r?.id,
                            dia: undefined,
                            hora: undefined,
                          })}
                          aria-current={current ? "true" : undefined}
                          className={`btn btn-sm ${current ? "" : "btn-secondary hover:border-[var(--tenant)]"}`}
                          style={
                            current
                              ? {
                                  background: "var(--tenant)",
                                  color: "var(--tenant-text)",
                                }
                              : undefined
                          }
                        >
                          {r ? r.name : "Me da igual"}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </nav>
            ) : null}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl first-letter:uppercase">{monthLabel}</h2>
              <div className="flex gap-2">
                {month > thisMonth ? (
                  <Link
                    href={href({ mes: addMonths(month, -1), dia: undefined })}
                    className="btn btn-secondary btn-sm"
                    aria-label="Mes anterior"
                  >
                    ←
                  </Link>
                ) : (
                  <span
                    className="btn btn-secondary btn-sm opacity-40"
                    aria-hidden="true"
                  >
                    ←
                  </span>
                )}
                <Link
                  href={href({ mes: addMonths(month, 1), dia: undefined })}
                  className="btn btn-secondary btn-sm"
                  aria-label="Mes siguiente"
                >
                  →
                </Link>
              </div>
            </div>
            <div className="grid gap-6 lg:grid-cols-[1fr_12rem]">
              <div>
                <div
                  className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-ink-soft"
                  aria-hidden="true"
                >
                  {WEEKDAY_HEADERS.map((d) => (
                    <span key={d} className="py-1">
                      {d}
                    </span>
                  ))}
                </div>
                <ol className="grid grid-cols-7 gap-1">
                  {lead > 0 ? (
                    <li
                      aria-hidden="true"
                      style={{ gridColumn: `span ${lead}` }}
                    />
                  ) : null}
                  {days.map((day) => {
                    const available = byDate.has(day);
                    const isSelected = day === selected;
                    const label = formatLongDate(startOfDay(day, tz), tz);
                    return (
                      <li key={day}>
                        {available ? (
                          <Link
                            href={href({ dia: day, hora: undefined })}
                            aria-label={`${label}, hay huecos`}
                            aria-current={isSelected ? "date" : undefined}
                            className={`grid aspect-square place-items-center rounded-lg font-semibold tabular-nums ${
                              isSelected ? "" : "tenant-tint"
                            }`}
                            style={
                              isSelected
                                ? {
                                    background: "var(--tenant)",
                                    color: "var(--tenant-text)",
                                  }
                                : undefined
                            }
                          >
                            {Number(day.slice(8))}
                          </Link>
                        ) : (
                          <span className="grid aspect-square place-items-center rounded-lg text-ink-soft/50 tabular-nums">
                            <span className="sr-only">{label}, sin huecos</span>
                            <span aria-hidden="true">
                              {Number(day.slice(8))}
                            </span>
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>
              <div>
                {selected ? (
                  <>
                    <h3 className="mb-2 text-sm font-semibold first-letter:uppercase">
                      {formatLongDate(daySlots[0], tz)}
                    </h3>
                    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:flex lg:max-h-96 lg:flex-col lg:overflow-y-auto">
                      {daySlots.map((slot) => (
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
                  </>
                ) : (
                  <p className="text-sm text-ink-soft">
                    No quedan huecos este mes.{" "}
                    <Link
                      href={href({ mes: addMonths(month, 1), dia: undefined })}
                      className="link"
                    >
                      Mira el siguiente
                    </Link>
                    .
                  </p>
                )}
              </div>
            </div>
          </>
        )}
        <div className="mt-6 border-t border-line pt-4">
          <TimeZonePicker current={tz} />
        </div>
      </section>
    </div>
  );
}

async function Themed(props: PageProps<"/[tenant]/[event]">) {
  const { tenant: slug } = await props.params;
  const tenant = await tenantBySlug(slug);
  return (
    <TenantTheme color={tenant.brandColor} className="flex flex-1 flex-col">
      <div className="h-2" style={{ background: "var(--tenant)" }} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 md:px-6 md:py-12">
        <Booker {...props} />
      </main>
      <TenantFooter tenant={tenant} />
    </TenantTheme>
  );
}

export default function Page(props: PageProps<"/[tenant]/[event]">) {
  return (
    <Suspense fallback={<main className="flex-1" />}>
      <Themed {...props} />
    </Suspense>
  );
}
