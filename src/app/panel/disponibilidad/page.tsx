import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { requireMembership } from "@/auth/session";
import { SubmitButton } from "@/components/ui/submit-button";
import { tenantContext } from "@/lib/tenant-context";
import {
  availability,
  type DateException,
  formatTime,
  MAX_EXCEPTION_NOTE_LENGTH,
  WEEKDAYS,
  zonedParts,
} from "@/modules/scheduling";
import { canManage } from "@/modules/tenancy";
import { PageHeader } from "../page-header";
import { removeClosedDayAction } from "./actions";
import { ClosedDayForm } from "./closed-day-form";
import { ScheduleForm } from "./schedule-form";

export const metadata: Metadata = { title: "Horario" };

const LABELS = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];

const longDay = new Intl.DateTimeFormat("es-ES", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const day = (date: string) => longDay.format(new Date(`${date}T12:00:00Z`));

function period(e: DateException) {
  return e.startsOn === e.endsOn
    ? day(e.startsOn)
    : `Del ${day(e.startsOn)} al ${day(e.endsOn)}`;
}

function hours(e: DateException) {
  if (e.ranges.length === 0) return "Cerrado";
  return e.ranges
    .map((r) => `${formatTime(r.start)}–${formatTime(r.end)}`)
    .join(" y ");
}

export default async function AvailabilityPage() {
  await connection();
  const { membership } = await requireMembership();
  const tenant = await tenantContext(membership.tenant);
  const [schedule, exceptions] = await Promise.all([
    availability.get(tenant),
    availability.exceptions(tenant),
  ]);
  const manager = canManage(membership.role);
  const today = zonedParts(new Date(), tenant.timeZone).date;
  const days = WEEKDAYS.map((weekday) => ({
    weekday,
    label: LABELS[weekday],
    ranges: schedule.days[weekday].map((r) => ({
      start: formatTime(r.start),
      end: formatTime(r.end),
    })),
  }));
  return (
    <>
      <PageHeader
        title="Horario"
        description="Cuándo atiendes. Tus clientes solo ven huecos dentro de estos tramos y que no choquen con otras citas."
      />
      <ScheduleForm timeZone={schedule.timeZone} days={days} />

      <section
        className="mt-10 grid gap-6 lg:grid-cols-[1fr_24rem]"
        aria-labelledby="closed-days"
      >
        <div>
          <h2 id="closed-days" className="text-xl">
            Días cerrados y horario especial
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Vacaciones, festivos o un día con otro horario. Mandan sobre el
            horario de la semana. Las citas que ya tengas esos días no se
            cancelan.
          </p>
          {exceptions.length === 0 ? (
            <p className="card mt-4 p-5 text-sm text-ink-soft">
              No hay días cerrados próximos.
            </p>
          ) : (
            <ul className="card mt-4 divide-y divide-line">
              {exceptions.map((e) => (
                <li
                  key={e.id}
                  className="flex flex-wrap items-start justify-between gap-3 p-4"
                >
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold">{period(e)}</p>
                    <p className="text-ink-soft">
                      {hours(e)}
                      {e.note ? ` · ${e.note}` : null}
                    </p>
                    {e.bookings > 0 ? (
                      <p
                        role="note"
                        className="mt-2 rounded-lg bg-sun-100 px-3 py-2 text-ink"
                      >
                        {e.bookings === 1
                          ? "1 cita esos días sigue en pie."
                          : `${e.bookings} citas esos días siguen en pie.`}{" "}
                        <Link href="/panel/citas" className="link">
                          Ver citas
                        </Link>
                      </p>
                    ) : null}
                  </div>
                  {manager ? (
                    <form action={removeClosedDayAction}>
                      <input type="hidden" name="id" value={e.id} />
                      <SubmitButton
                        className="btn btn-secondary btn-sm"
                        pendingLabel="Quitando…"
                      >
                        Quitar
                      </SubmitButton>
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
        {manager ? (
          <div className="card self-start p-5">
            <h3 className="mb-4 text-lg">Añadir</h3>
            <ClosedDayForm today={today} noteMax={MAX_EXCEPTION_NOTE_LENGTH} />
          </div>
        ) : null}
      </section>
    </>
  );
}
