import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { requireMembership } from "@/auth/session";
import { SubmitButton } from "@/components/ui/submit-button";
import { tenantContext } from "@/lib/tenant-context";
import {
  availability,
  eventTypes,
  formatTime,
  MAX_RESOURCE_NAME,
  MAX_TIME_OFF_NOTE,
  ResourceNotFoundError,
  resources,
  WEEKDAYS,
  zonedParts,
} from "@/modules/scheduling";
import { canManage } from "@/modules/tenancy";
import { ScheduleForm } from "../../disponibilidad/schedule-form";
import { PageHeader } from "../../page-header";
import {
  clearResourceScheduleAction,
  removeTimeOffAction,
  saveResourceScheduleAction,
  updateResourceAction,
} from "../actions";
import { ResourceForm } from "../resource-form";
import { RemoveResourceForm } from "./remove-form";
import { ServicesForm } from "./services-form";
import { TimeOffForm } from "./time-off-form";

export const metadata: Metadata = { title: "Puesto" };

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
const citas = (n: number) => (n === 1 ? "1 cita" : `${n} citas`);

export default async function ResourcePage({
  params,
}: PageProps<"/panel/equipo/[id]">) {
  await connection();
  const { membership } = await requireMembership();
  const tenant = await tenantContext(membership.tenant);
  const { id } = await params;
  const [resource, business, services] = await Promise.all([
    resources.get(tenant, id).catch((error) => {
      if (error instanceof ResourceNotFoundError) notFound();
      throw error;
    }),
    availability.get(tenant),
    eventTypes.list(tenant.id),
  ]);
  const manager = canManage(membership.role);
  const today = zonedParts(new Date(), tenant.timeZone).date;
  const week = resource.days ?? business.days;
  const days = WEEKDAYS.map((weekday) => ({
    weekday,
    label: LABELS[weekday],
    ranges: week[weekday].map((r) => ({
      start: formatTime(r.start),
      end: formatTime(r.end),
    })),
  }));
  const used = resource.used;

  return (
    <>
      <p className="mb-2 text-sm">
        <Link
          href="/panel/equipo"
          className="link inline-flex min-h-9 items-center"
        >
          ← Equipo y puestos
        </Link>
      </p>
      <PageHeader
        title={resource.name}
        description={
          resource.active
            ? resource.pending > 0
              ? `${citas(resource.pending)} pendientes.`
              : "Sin citas pendientes."
            : "De baja: no recibe citas nuevas."
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-8">
          <section aria-labelledby="hours">
            <h2 id="hours" className="text-xl">
              Horario
            </h2>
            <p className="mt-1 mb-4 text-sm text-ink-soft">
              {resource.days
                ? "Tiene horario propio. Solo recibe citas en la parte que coincide con el horario del negocio, y nunca en sus días cerrados."
                : "Sigue el horario del negocio. Si trabaja menos horas, cámbialas aquí: solo recibirá citas en la parte que coincida con el del negocio."}
            </p>
            {manager ? (
              <>
                <ScheduleForm
                  // The form starts again from what was saved.
                  key={resource.days ? "own" : "business"}
                  timeZone={tenant.timeZone}
                  days={days}
                  action={saveResourceScheduleAction}
                  showTimeZone={false}
                  closedLabel="No trabaja"
                  hidden={{ id: resource.id }}
                  submitLabel={
                    resource.days
                      ? "Guardar horario"
                      : "Guardar como horario propio"
                  }
                />
                {resource.days ? (
                  <form action={clearResourceScheduleAction} className="mt-3">
                    <input type="hidden" name="id" value={resource.id} />
                    <SubmitButton
                      className="btn btn-secondary"
                      pendingLabel="Cambiando…"
                    >
                      Usar el horario del negocio
                    </SubmitButton>
                  </form>
                ) : null}
              </>
            ) : (
              <ul className="card divide-y divide-line text-sm">
                {days.map((d) => (
                  <li key={d.weekday} className="flex gap-4 p-3">
                    <span className="w-28 font-semibold">{d.label}</span>
                    <span className="text-ink-soft">
                      {d.ranges.length === 0
                        ? "No trabaja"
                        : d.ranges
                            .map((r) => `${r.start}–${r.end}`)
                            .join(" y ")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="time-off">
            <h2 id="time-off" className="text-xl">
              Días libres
            </h2>
            <p className="mt-1 text-sm text-ink-soft">
              Vacaciones o días que no trabaja. Las citas que ya tenga esos días
              no se cancelan.
            </p>
            {resource.timeOff.length === 0 ? (
              <p className="card mt-4 p-5 text-sm text-ink-soft">
                No hay días libres próximos.
              </p>
            ) : (
              <ul className="card mt-4 divide-y divide-line">
                {resource.timeOff.map((t) => (
                  <li
                    key={t.id}
                    className="flex flex-wrap items-start justify-between gap-3 p-4"
                  >
                    <div className="min-w-0 text-sm">
                      <p className="font-semibold">
                        {t.startsOn === t.endsOn
                          ? day(t.startsOn)
                          : `Del ${day(t.startsOn)} al ${day(t.endsOn)}`}
                      </p>
                      {t.note ? (
                        <p className="text-ink-soft">{t.note}</p>
                      ) : null}
                      {t.bookings > 0 ? (
                        <p
                          role="note"
                          className="mt-2 rounded-lg bg-sun-100 px-3 py-2 text-ink"
                        >
                          {t.bookings === 1
                            ? "1 cita esos días sigue en pie."
                            : `${t.bookings} citas esos días siguen en pie.`}{" "}
                          <Link href="/panel/citas" className="link">
                            Ver citas
                          </Link>
                        </p>
                      ) : null}
                    </div>
                    {manager ? (
                      <form action={removeTimeOffAction}>
                        <input type="hidden" name="id" value={resource.id} />
                        <input type="hidden" name="timeOffId" value={t.id} />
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
            {manager ? (
              <div className="card mt-4 p-5">
                <h3 className="mb-4 text-lg">Añadir días libres</h3>
                <TimeOffForm
                  id={resource.id}
                  today={today}
                  noteMax={MAX_TIME_OFF_NOTE}
                />
              </div>
            ) : null}
          </section>

          {services.length > 0 ? (
            <section aria-labelledby="services">
              <h2 id="services" className="text-xl">
                Servicios que hace
              </h2>
              <p className="mt-1 mb-4 text-sm text-ink-soft">
                Solo recibe citas de los servicios marcados. Con todos marcados,
                hará también los que crees más adelante.
              </p>
              <div className="card p-5">
                {manager ? (
                  <ServicesForm
                    id={resource.id}
                    services={services.map((s) => ({
                      id: s.id,
                      title: s.title,
                      hidden: !s.active,
                      checked:
                        resource.services.length === 0 ||
                        resource.services.includes(s.id),
                    }))}
                  />
                ) : (
                  <p className="text-sm">
                    {resource.services.length === 0
                      ? "Todos los servicios"
                      : services
                          .filter((s) => resource.services.includes(s.id))
                          .map((s) => s.title)
                          .join(", ")}
                  </p>
                )}
              </div>
            </section>
          ) : null}
        </div>

        {manager ? (
          <div className="space-y-6 self-start">
            <section className="card p-5" aria-labelledby="details">
              <h2 id="details" className="mb-4 text-lg">
                Datos
              </h2>
              <ResourceForm
                action={updateResourceAction}
                resource={resource}
                nameMax={MAX_RESOURCE_NAME}
                submitLabel="Guardar"
              />
            </section>
            {resource.active ? (
              <section className="card p-5" aria-labelledby="remove">
                <h2 id="remove" className="text-lg">
                  {used ? "Dar de baja" : "Eliminar"}
                </h2>
                <p className="mt-1 mb-4 text-sm text-ink-soft">
                  {used
                    ? "Deja de recibir citas nuevas. Sus citas no se cancelan: puedes cambiarlas de puesto desde cada cita. Podrás volver a activarlo."
                    : "Nunca ha tenido citas, así que se borra del todo."}
                </p>
                <RemoveResourceForm id={resource.id} used={used} />
              </section>
            ) : null}
          </div>
        ) : null}
      </div>
    </>
  );
}
