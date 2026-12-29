import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ArrowRightIcon, ClockIcon, UsersIcon } from "@/components/icons";
import { TenantFooter, TenantMark } from "@/components/tenant-header";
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
  // In the current month the grid starts on the Monday of this week: weeks
  // already gone would only push the free days down on a phone.
  const thisMonday = addDays(today, -((weekdayOf(today) + 6) % 7));
  const gridStart =
    month === thisMonth && thisMonday > monthStart ? thisMonday : monthStart;
  const lead = (weekdayOf(gridStart) + 6) % 7;
  const days: LocalDate[] = [];
  for (let d = gridStart; d < nextMonthStart; d = addDays(d, 1)) days.push(d);
  const monthLabel = formatMonth(startOfDay(`${month}-15`, tz), tz);
  const location = describeLocation(eventType);

  // Times grouped as people say them: morning, afternoon, evening.
  const parts = [
    { label: "Mañana", until: 14 * 60 },
    { label: "Tarde", until: 21 * 60 },
    { label: "Noche", until: 24 * 60 },
  ]
    .map((part, i, all) => ({
      label: part.label,
      slots: daySlots.filter((slot) => {
        const minutes = zonedParts(slot, tz).minutes;
        return minutes < part.until && (i === 0 || minutes >= all[i - 1].until);
      }),
    }))
    .filter((part) => part.slots.length > 0);
  const step = chosen ? 2 : 1;

  return (
    <>
      <header className="tenant-hero relative overflow-hidden rounded-b-[2rem] px-5 pt-5 pb-16 md:pt-8 md:pb-20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 size-60 rounded-full border-[30px] border-current opacity-10"
        />
        <div className="relative mx-auto max-w-3xl">
          <Link
            href={`/${tenant.slug}`}
            className="inline-flex min-h-11 items-center gap-2.5 rounded-full pr-3 font-semibold"
          >
            <span className="rounded-xl bg-surface p-0.5">
              <TenantMark tenant={tenant} />
            </span>
            <span>
              <span className="sr-only">Volver a </span>
              {tenant.name}
            </span>
          </Link>
          <h1 className="animate-enter mt-5 text-4xl md:text-5xl">
            {eventType.title}
          </h1>
          <ul
            className="animate-enter mt-4 flex flex-wrap gap-2"
            style={{ animationDelay: "0.06s" }}
          >
            <li className="tenant-chip">
              <ClockIcon className="size-4" />
              {durationLabel(eventType.durationMinutes)}
            </li>
            <li className="tenant-chip">{eventType.price}</li>
            {location && !chosen ? (
              <li className="tenant-chip">{location}</li>
            ) : null}
          </ul>
          {eventType.description && !chosen ? (
            <p
              className="animate-enter mt-4 max-w-xl whitespace-pre-line"
              style={{ animationDelay: "0.12s" }}
            >
              {eventType.description}
            </p>
          ) : null}
        </div>
      </header>

      <div className="relative mx-auto -mt-10 w-full max-w-3xl px-3 md:px-6">
        <ol
          aria-label="Pasos para reservar"
          className="mb-3 grid grid-cols-2 gap-2 rounded-2xl bg-surface p-2 text-sm font-semibold shadow-sm"
        >
          {["Día y hora", "Tus datos"].map((label, i) => {
            const n = i + 1;
            const done = n < step;
            const current = n === step;
            return (
              <li
                key={label}
                aria-current={current ? "step" : undefined}
                className={`flex items-center gap-2 rounded-xl px-3 py-2 ${current ? "tenant-tint text-ink" : "text-ink-soft"}`}
              >
                <span
                  className={`grid size-6 shrink-0 place-items-center rounded-full text-xs ${current || done ? "tenant-picked" : "bg-canvas"}`}
                  aria-hidden="true"
                >
                  {done ? "✓" : n}
                </span>
                {label}
              </li>
            );
          })}
        </ol>

        <section className="card p-4 shadow-md md:p-6">
          {chosen ? (
            <>
              <div className="tenant-hero relative mb-6 overflow-hidden rounded-2xl p-5">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-8 -bottom-10 size-32 rounded-full border-[18px] border-current opacity-10"
                />
                <p className="text-sm font-semibold opacity-90">Tu cita</p>
                <p className="mt-1 font-display text-4xl font-bold tabular-nums">
                  {formatClock(chosen, tz)}
                </p>
                <p className="mt-1 font-semibold">
                  <span className="inline-block first-letter:uppercase">
                    {formatLongDate(chosen, tz)}
                  </span>
                  {picked ? (
                    <>
                      <br />
                      <span className="inline-block first-letter:uppercase">
                        {whomPhrase(picked)}
                      </span>
                    </>
                  ) : null}
                </p>
                <Link
                  href={href({ hora: undefined })}
                  className="relative mt-4 inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold"
                  style={{
                    background: "var(--tenant-text)",
                    color: "var(--tenant)",
                  }}
                >
                  Cambiar hora
                </Link>
              </div>
              <h2 className="mb-4 text-2xl">Tus datos</h2>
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
                  <h2 id="who" className="mb-3 text-xl">
                    ¿Con quién?
                  </h2>
                  <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                    {[null, ...choices].map((r) => {
                      const current = (r?.id ?? null) === (picked?.id ?? null);
                      return (
                        <li key={r?.id ?? "any"} className="shrink-0">
                          <Link
                            href={href({
                              con: r?.id,
                              dia: undefined,
                              hora: undefined,
                            })}
                            aria-current={current ? "true" : undefined}
                            className={`flex min-h-12 items-center gap-2 rounded-full border py-1.5 pr-4 pl-1.5 font-semibold transition duration-200 active:scale-95 ${current ? "tenant-picked border-transparent" : "border-line bg-surface hover:border-[var(--tenant)]"}`}
                          >
                            <span
                              aria-hidden="true"
                              className={`grid size-8 place-items-center rounded-full text-sm ${current ? "bg-surface text-ink" : "tenant-tint text-ink"}`}
                            >
                              {r ? (
                                r.name.charAt(0).toUpperCase()
                              ) : (
                                <UsersIcon className="size-4" />
                              )}
                            </span>
                            {r ? r.name : "Me da igual"}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </nav>
              ) : null}
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-xl first-letter:uppercase">{monthLabel}</h2>
                <div className="flex gap-2">
                  {month > thisMonth ? (
                    <Link
                      href={href({ mes: addMonths(month, -1), dia: undefined })}
                      className="grid size-11 place-items-center rounded-full border border-line bg-surface transition hover:border-[var(--tenant)] active:scale-95"
                      aria-label="Mes anterior"
                    >
                      <ArrowRightIcon className="size-5 rotate-180" />
                    </Link>
                  ) : (
                    <span
                      className="grid size-11 place-items-center rounded-full border border-line opacity-40"
                      aria-hidden="true"
                    >
                      <ArrowRightIcon className="size-5 rotate-180" />
                    </span>
                  )}
                  <Link
                    href={href({ mes: addMonths(month, 1), dia: undefined })}
                    className="grid size-11 place-items-center rounded-full border border-line bg-surface transition hover:border-[var(--tenant)] active:scale-95"
                    aria-label="Mes siguiente"
                  >
                    <ArrowRightIcon className="size-5" />
                  </Link>
                </div>
              </div>
              <div className="grid gap-6 md:grid-cols-[1fr_15rem]">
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
                      const isToday = day === today;
                      const label = formatLongDate(startOfDay(day, tz), tz);
                      return (
                        <li key={day}>
                          {available ? (
                            <Link
                              href={href({ dia: day, hora: undefined })}
                              aria-label={`${label}, hay huecos`}
                              aria-current={isSelected ? "date" : undefined}
                              className={`relative grid aspect-square place-items-center rounded-xl font-semibold tabular-nums transition duration-200 active:scale-90 ${
                                isSelected
                                  ? "tenant-picked scale-105"
                                  : "tenant-tint hover:ring-2 hover:ring-[var(--tenant)]"
                              }`}
                            >
                              {Number(day.slice(8))}
                              <span
                                aria-hidden="true"
                                className="absolute bottom-1.5 size-1 rounded-full"
                                style={{
                                  background: isSelected
                                    ? "var(--tenant-text)"
                                    : "var(--tenant)",
                                }}
                              />
                            </Link>
                          ) : (
                            <span
                              className={`grid aspect-square place-items-center rounded-xl text-ink-soft/50 tabular-nums ${isToday ? "ring-1 ring-line" : ""}`}
                            >
                              <span className="sr-only">
                                {label}, sin huecos
                              </span>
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
                      <h3 className="mb-1 text-lg first-letter:uppercase">
                        {formatLongDate(daySlots[0], tz)}
                      </h3>
                      <p className="mb-3 text-sm text-ink-soft">
                        {daySlots.length === 1
                          ? "Queda 1 hora libre"
                          : `${daySlots.length} horas libres`}
                      </p>
                      <div
                        key={`${selected}-${picked?.id ?? "any"}`}
                        className="space-y-4 md:max-h-[26rem] md:overflow-y-auto md:pr-1"
                      >
                        {parts.map((part) => (
                          <div key={part.label}>
                            <h4 className="mb-2 text-xs font-semibold tracking-wide text-ink-soft uppercase">
                              {part.label}
                            </h4>
                            <ul className="grid grid-cols-3 gap-2 md:grid-cols-2">
                              {part.slots.map((slot, i) => (
                                <li
                                  key={slot.toISOString()}
                                  className="animate-enter"
                                  style={{
                                    animationDelay: `${Math.min(i, 12) * 0.03}s`,
                                    animationDuration: "0.4s",
                                  }}
                                >
                                  <Link
                                    href={href({ hora: slot.toISOString() })}
                                    className="flex min-h-12 w-full items-center justify-center rounded-xl border border-line bg-surface font-semibold tabular-nums transition duration-200 hover:border-[var(--tenant)] hover:bg-[color-mix(in_srgb,var(--tenant)_8%,var(--color-surface))] active:scale-95"
                                  >
                                    {formatClock(slot, tz)}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className="rounded-xl bg-canvas p-4 text-sm text-ink-soft">
                      No quedan huecos este mes.{" "}
                      <Link
                        href={href({
                          mes: addMonths(month, 1),
                          dia: undefined,
                        })}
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
    </>
  );
}

async function Themed(props: PageProps<"/[tenant]/[event]">) {
  const { tenant: slug } = await props.params;
  const tenant = await tenantBySlug(slug);
  return (
    <TenantTheme color={tenant.brandColor} className="flex flex-1 flex-col">
      <main className="flex-1 pb-10">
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
