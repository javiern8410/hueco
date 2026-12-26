import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { requireMembership } from "@/auth/session";
import {
  CalendarIcon,
  ClockIcon,
  LinkIcon,
  UsersIcon,
} from "@/components/icons";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatClock, formatLongDate } from "@/lib/format";
import { resourceTone } from "@/lib/resource-tone";
import { tenantContext } from "@/lib/tenant-context";
import {
  addDays,
  type BookingListItem,
  type BookingScope,
  booking,
  contacts,
  isLocalDate,
  resources,
  zonedParts,
} from "@/modules/scheduling";
import { cancelBookingAction } from "./actions";
import { type DayColumn, DayView } from "./day-view";
import { PageHeader } from "./page-header";

export const metadata: Metadata = { title: "Citas" };

const tabs: { scope: BookingScope; label: string }[] = [
  { scope: "upcoming", label: "Próximas" },
  { scope: "past", label: "Pasadas" },
  { scope: "cancelled", label: "Canceladas" },
];

function groupByDay(items: BookingListItem[], timeZone: string) {
  const groups = new Map<string, BookingListItem[]>();
  for (const item of items) {
    const key = zonedParts(item.startsAt, timeZone).date;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.values()];
}

export default async function BookingsPage({
  searchParams,
}: PageProps<"/panel">) {
  await connection();
  const { membership } = await requireMembership();
  const { ver, fecha, puesto } = await searchParams;
  const tenant = await tenantContext(membership.tenant);
  const tz = membership.tenant.timeZone;
  const now = new Date();
  const today = zonedParts(now, tz).date;

  // With several chairs: a day view by column, and a filter on the lists.
  const team = await resources.list(tenant);
  const several = team.length > 1;
  const dayView = several && ver === "dia";
  const scope = tabs.find((tab) => tab.scope === ver)?.scope ?? "upcoming";
  const picked =
    several && typeof puesto === "string"
      ? team.find((r) => r.id === puesto)
      : undefined;
  const date = typeof fecha === "string" && isLocalDate(fecha) ? fecha : today;
  const dayItems = dayView ? await booking().day(tenant, date) : [];
  // Active ones in their order and colour; one off duty only if it has
  // bookings that day.
  const active = team.filter((r) => r.active);
  const columns: DayColumn[] = [
    ...active.map((r, index) => ({
      id: r.id,
      name: r.name,
      tone: resourceTone(index),
      active: true,
    })),
    ...team
      .filter((r) => !r.active && dayItems.some((b) => b.resourceId === r.id))
      .map((r, index) => ({
        id: r.id,
        name: r.name,
        tone: resourceTone(active.length + index),
        active: false,
      })),
  ];
  const listHref = (changes: { ver?: string; puesto?: string }) => {
    const next = new URLSearchParams();
    const v = "ver" in changes ? changes.ver : ver;
    const p = "puesto" in changes ? changes.puesto : picked?.id;
    if (typeof v === "string" && v !== "upcoming") next.set("ver", v);
    if (p) next.set("puesto", p);
    const query = next.toString();
    return query ? `/panel?${query}` : "/panel";
  };

  const [items, upcoming, clients] = await Promise.all([
    dayView
      ? Promise.resolve([])
      : booking().list(membership.tenant.id, {
          scope,
          now,
          limit: 200,
          resourceId: picked?.id,
        }),
    booking().list(membership.tenant.id, {
      scope: "upcoming",
      now,
      limit: 500,
    }),
    contacts.list(membership.tenant.id),
  ]);
  const weekEnd = addDays(today, 7);
  const dayOf = (b: BookingListItem) => zonedParts(b.startsAt, tz).date;
  const stats = [
    {
      label: "Hoy",
      value: upcoming.filter((b) => dayOf(b) === today).length,
      icon: ClockIcon,
      tone: "bg-sun-100 text-sun-700",
    },
    {
      label: "Próximos 7 días",
      value: upcoming.filter((b) => dayOf(b) < weekEnd).length,
      icon: CalendarIcon,
      tone: "bg-mint-100 text-mint-700",
    },
    {
      label: "Clientes",
      value: clients.length,
      icon: UsersIcon,
      tone: "bg-grape-100 text-grape-700",
    },
  ];

  return (
    <>
      <PageHeader
        title="Citas"
        description={`Horas en ${tz.replace(/_/g, " ")}.`}
        actions={
          <Link href="/panel/citas/nueva" className="btn btn-primary">
            Nueva cita
          </Link>
        }
      />
      <section
        aria-label="Resumen"
        className="mb-8 grid grid-cols-3 gap-3 xl:grid-cols-4"
      >
        {stats.map(({ label, value, icon: StatIcon, tone }) => (
          <div
            key={label}
            className="card flex flex-col items-start gap-2 p-3 sm:p-4 xl:flex-row xl:items-center xl:gap-4"
          >
            <span
              className={`grid size-9 place-items-center rounded-xl sm:size-11 ${tone}`}
            >
              <StatIcon className="size-5" />
            </span>
            <span>
              <span className="block font-display text-3xl font-bold tabular-nums">
                {value}
              </span>
              <span className="text-sm leading-tight text-ink-soft">
                {label}
              </span>
            </span>
          </div>
        ))}
        <Link
          href={`/${membership.tenant.slug}`}
          target="_blank"
          className="group col-span-3 flex items-center gap-4 rounded-2xl bg-primary p-4 text-white transition-colors hover:bg-brand-900 xl:col-span-1"
        >
          <span className="grid size-11 place-items-center rounded-xl bg-white/15">
            <LinkIcon className="size-5" />
          </span>
          <span className="min-w-0">
            <span className="block font-semibold">Tu página de reservas</span>
            <span className="block truncate text-sm text-brand-200">
              /{membership.tenant.slug}
            </span>
          </span>
        </Link>
      </section>
      <nav aria-label="Filtrar citas" className="mb-5 flex flex-wrap gap-2">
        {several ? (
          <Link
            href={`/panel?ver=dia${picked ? `&puesto=${picked.id}` : ""}`}
            aria-current={dayView ? "page" : undefined}
            className={`btn btn-sm ${dayView ? "btn-primary" : "btn-secondary"}`}
          >
            Día por puesto
          </Link>
        ) : null}
        {tabs.map((tab) => {
          const current = !dayView && tab.scope === scope;
          return (
            <Link
              key={tab.scope}
              href={listHref({ ver: tab.scope })}
              aria-current={current ? "page" : undefined}
              className={`btn btn-sm ${current ? "btn-primary" : "btn-secondary"}`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>

      {several && !dayView ? (
        <form
          action="/panel"
          className="mb-5 flex flex-wrap items-end gap-2"
          aria-label="Filtrar por puesto"
        >
          {scope !== "upcoming" ? (
            <input type="hidden" name="ver" value={scope} />
          ) : null}
          <label className="label w-full sm:w-auto" htmlFor="filter-resource">
            Puesto
          </label>
          <select
            id="filter-resource"
            name="puesto"
            defaultValue={picked?.id ?? ""}
            className="input w-auto min-w-48"
          >
            <option value="">Todos</option>
            {team.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
                {r.active ? "" : " (de baja)"}
              </option>
            ))}
          </select>
          <button type="submit" className="btn btn-secondary">
            Ver
          </button>
          {picked ? (
            <Link
              href={listHref({ puesto: undefined })}
              className="link inline-flex min-h-11 items-center text-sm"
            >
              Quitar filtro
            </Link>
          ) : null}
        </form>
      ) : null}

      {dayView ? (
        <DayView
          date={date}
          today={today}
          timeZone={tz}
          columns={columns}
          items={dayItems}
          shown={columns.find((c) => c.id === picked?.id)?.id ?? columns[0].id}
        />
      ) : items.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="font-semibold">
            {picked
              ? `${picked.name} no tiene citas aquí.`
              : scope === "upcoming"
                ? "No tienes citas próximas."
                : scope === "past"
                  ? "Aún no hay citas pasadas."
                  : "No hay citas canceladas."}
          </p>
          {scope === "upcoming" && !picked ? (
            <p className="mt-1 text-ink-soft">
              Comparte el enlace de tu página para que tus clientes reserven, o
              revisa tus{" "}
              <Link href="/panel/servicios" className="link">
                servicios
              </Link>
              .
            </p>
          ) : null}
        </div>
      ) : (
        <div className="space-y-6">
          {groupByDay(items, tz).map((day) => (
            <section key={day[0].id}>
              <h2 className="mb-2 text-base font-semibold first-letter:uppercase text-ink-soft">
                {formatLongDate(day[0].startsAt, tz)}
              </h2>
              <ul className="card divide-y divide-line">
                {day.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-start gap-x-4 gap-y-2 p-4"
                  >
                    <p className="font-semibold tabular-nums sm:w-28 sm:shrink-0">
                      {formatClock(item.startsAt, tz)}–
                      {formatClock(item.endsAt, tz)}
                    </p>
                    <div className="order-last min-w-0 basis-full sm:order-none sm:basis-0 sm:flex-1">
                      <p className="font-semibold">
                        {item.contactId ? (
                          <Link
                            href={`/panel/clientes/${item.contactId}`}
                            className="hover:underline"
                          >
                            {item.attendee.name}
                          </Link>
                        ) : (
                          item.attendee.name
                        )}
                      </p>
                      <p className="text-sm text-ink-soft">{item.eventTitle}</p>
                      <p className="text-sm break-words text-ink-soft">
                        {item.attendee.email}
                        {item.attendee.phone ? ` · ${item.attendee.phone}` : ""}
                      </p>
                      {item.notes ? (
                        <p className="mt-1 text-sm">“{item.notes}”</p>
                      ) : null}
                      {item.cancelReason ? (
                        <p className="mt-1 text-sm text-danger">
                          Motivo: {item.cancelReason}
                        </p>
                      ) : null}
                      {item.internalNote ? (
                        <p className="mt-1 text-sm text-ink-soft">
                          <span className="font-semibold">Nota interna:</span>{" "}
                          {item.internalNote}
                        </p>
                      ) : null}
                      <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                        {item.status === "no_show" ? (
                          <span className="badge badge-danger">No vino</span>
                        ) : null}
                        <Link
                          href={`/panel/citas/${item.id}`}
                          className="link inline-flex min-h-9 items-center"
                        >
                          {scope === "past" ? "Ver cita y nota" : "Ver cita"}
                        </Link>
                      </p>
                    </div>
                    {scope === "upcoming" ? (
                      <details className="ml-auto text-sm open:basis-full sm:ml-0 sm:open:basis-auto">
                        <summary className="btn btn-danger btn-sm cursor-pointer list-none">
                          Cancelar
                        </summary>
                        <form
                          action={cancelBookingAction}
                          className="mt-2 flex flex-col gap-2"
                        >
                          <input type="hidden" name="id" value={item.id} />
                          <label
                            className="label"
                            htmlFor={`reason-${item.id}`}
                          >
                            Motivo (se envía al cliente)
                          </label>
                          <input
                            id={`reason-${item.id}`}
                            name="reason"
                            className="input"
                            maxLength={500}
                          />
                          <SubmitButton
                            className="btn btn-danger btn-sm"
                            pendingLabel="Cancelando…"
                          >
                            Confirmar cancelación
                          </SubmitButton>
                        </form>
                      </details>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
