import Link from "next/link";
import { formatClock, formatLongDate } from "@/lib/format";
import { resourceInitials } from "@/lib/resource-tone";
import {
  addDays,
  type BookingListItem,
  type LocalDate,
  zonedToUtc,
} from "@/modules/scheduling";

export interface DayColumn {
  readonly id: string;
  readonly name: string;
  /** Its place among the active ones, for its colour. */
  readonly tone: string;
  readonly active: boolean;
}

const citas = (n: number) =>
  n === 0 ? "Sin citas" : n === 1 ? "1 cita" : `${n} citas`;

/**
 * One column per chair or professional for a day. On mobile one column at a
 * time, picked with the chips above; from `md`, all side by side.
 */
export function DayView({
  date,
  today,
  timeZone,
  columns,
  items,
  shown,
}: {
  date: LocalDate;
  today: LocalDate;
  timeZone: string;
  columns: DayColumn[];
  items: BookingListItem[];
  /** The column shown on mobile. */
  shown: string;
}) {
  const noon = zonedToUtc(date, 12 * 60, timeZone) ?? new Date();
  const dayHref = (day: LocalDate, puesto = shown) =>
    `/panel?ver=dia&fecha=${day}&puesto=${encodeURIComponent(puesto)}`;
  return (
    <section aria-labelledby="day-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="day-title" className="text-xl first-letter:uppercase">
          {formatLongDate(noon, timeZone)}
        </h2>
        <div className="flex gap-2">
          <Link
            href={dayHref(addDays(date, -1))}
            className="btn btn-secondary btn-sm"
            aria-label="Día anterior"
          >
            ←
          </Link>
          {date !== today ? (
            <Link href={dayHref(today)} className="btn btn-secondary btn-sm">
              Hoy
            </Link>
          ) : null}
          <Link
            href={dayHref(addDays(date, 1))}
            className="btn btn-secondary btn-sm"
            aria-label="Día siguiente"
          >
            →
          </Link>
        </div>
      </div>

      <nav aria-label="Puesto" className="mb-4 flex flex-wrap gap-2 md:hidden">
        {columns.map((column) => (
          <Link
            key={column.id}
            href={dayHref(date, column.id)}
            aria-current={column.id === shown ? "true" : undefined}
            className={`btn btn-sm ${column.id === shown ? "btn-primary" : "btn-secondary"}`}
          >
            {column.name}
          </Link>
        ))}
      </nav>

      <div className="overflow-x-auto md:pb-2">
        <div className="grid gap-4 md:auto-cols-[minmax(14rem,1fr)] md:grid-flow-col">
          {columns.map((column) => {
            const own = items.filter((b) => b.resourceId === column.id);
            return (
              <section
                key={column.id}
                aria-label={column.name}
                className={`card min-w-0 p-3 ${column.id === shown ? "" : "hidden md:block"}`}
              >
                <header className="mb-3 flex items-center gap-3 px-1">
                  <span
                    aria-hidden="true"
                    className={`grid size-9 shrink-0 place-items-center rounded-xl text-sm font-semibold ${column.tone}`}
                  >
                    {resourceInitials(column.name)}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold break-words">
                      {column.name}
                    </span>
                    <span className="block text-sm text-ink-soft">
                      {citas(own.length)}
                      {column.active ? "" : " · De baja"}
                    </span>
                  </span>
                </header>
                {own.length === 0 ? (
                  <p className="rounded-lg bg-canvas px-3 py-4 text-center text-sm text-ink-soft">
                    Libre todo el día.
                  </p>
                ) : (
                  <ol className="space-y-2">
                    {own.map((b) => (
                      <li key={b.id}>
                        <Link
                          href={`/panel/citas/${b.id}`}
                          className="block rounded-lg border border-line p-3 text-sm transition-colors hover:border-primary"
                        >
                          <span className="block font-semibold tabular-nums">
                            {formatClock(b.startsAt, timeZone)}–
                            {formatClock(b.endsAt, timeZone)}
                          </span>
                          <span className="block break-words font-semibold">
                            {b.attendee.name}
                          </span>
                          <span className="block text-ink-soft">
                            {b.eventTitle}
                          </span>
                          {b.status === "no_show" ? (
                            <span className="badge badge-danger mt-1">
                              No vino
                            </span>
                          ) : null}
                        </Link>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </section>
  );
}
