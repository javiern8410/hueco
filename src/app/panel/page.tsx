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
import {
  addDays,
  type BookingListItem,
  type BookingScope,
  booking,
  contacts,
  zonedParts,
} from "@/modules/scheduling";
import { cancelBookingAction } from "./actions";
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
  const { ver } = await searchParams;
  const scope = tabs.find((tab) => tab.scope === ver)?.scope ?? "upcoming";
  const tz = membership.tenant.timeZone;
  const now = new Date();
  const [items, upcoming, clients] = await Promise.all([
    booking().list(membership.tenant.id, { scope, now, limit: 200 }),
    booking().list(membership.tenant.id, {
      scope: "upcoming",
      now,
      limit: 500,
    }),
    contacts.list(membership.tenant.id),
  ]);
  const today = zonedParts(now, tz).date;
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
        description={
          <>
            Horas en {tz.replace(/_/g, " ")}. Tu página pública:{" "}
            <Link
              href={`/${membership.tenant.slug}`}
              className="link"
              target="_blank"
            >
              /{membership.tenant.slug}
            </Link>
          </>
        }
      />
      <section
        aria-label="Resumen"
        className="mb-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        {stats.map(({ label, value, icon: StatIcon, tone }) => (
          <div key={label} className="card flex items-center gap-4 p-4">
            <span
              className={`grid size-11 place-items-center rounded-xl ${tone}`}
            >
              <StatIcon className="size-5" />
            </span>
            <span>
              <span className="block font-display text-3xl font-bold tabular-nums">
                {value}
              </span>
              <span className="text-sm text-ink-soft">{label}</span>
            </span>
          </div>
        ))}
        <Link
          href={`/${membership.tenant.slug}`}
          target="_blank"
          className="group flex items-center gap-4 rounded-2xl bg-brand-700 p-4 text-white transition-colors hover:bg-brand-900"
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
      <nav aria-label="Filtrar citas" className="mb-5 flex gap-2">
        {tabs.map((tab) => (
          <Link
            key={tab.scope}
            href={
              tab.scope === "upcoming" ? "/panel" : `/panel?ver=${tab.scope}`
            }
            aria-current={tab.scope === scope ? "page" : undefined}
            className={`btn btn-sm ${tab.scope === scope ? "btn-primary" : "btn-secondary"}`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {items.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="font-semibold">
            {scope === "upcoming"
              ? "No tienes citas próximas."
              : scope === "past"
                ? "Aún no hay citas pasadas."
                : "No hay citas canceladas."}
          </p>
          {scope === "upcoming" ? (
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
                    className="flex flex-wrap items-start gap-4 p-4"
                  >
                    <p className="w-28 shrink-0 font-semibold tabular-nums">
                      {formatClock(item.startsAt, tz)}–
                      {formatClock(item.endsAt, tz)}
                    </p>
                    <div className="min-w-0 flex-1">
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
                      <p className="text-sm text-ink-soft">
                        {item.eventTitle} · {item.attendee.email}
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
                    </div>
                    {scope === "upcoming" ? (
                      <details className="text-sm">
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
