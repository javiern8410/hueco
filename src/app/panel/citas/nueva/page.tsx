import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { requireMembership } from "@/auth/session";
import { formatClock, formatLongDate } from "@/lib/format";
import { tenantContext } from "@/lib/tenant-context";
import {
  addDays,
  booking,
  type ContactSummary,
  contacts,
  eventTypes,
  isLocalDate,
  zonedParts,
  zonedToUtc,
} from "@/modules/scheduling";
import { PageHeader } from "../../page-header";
import { DayPicker } from "../day-picker";
import { type ContactOption, NewBookingForm } from "./new-booking-form";

export const metadata: Metadata = { title: "Nueva cita" };

const one = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

const toOption = (c: {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
}): ContactOption => ({
  id: c.id,
  name: c.name,
  detail: c.email ?? c.phone ?? "",
  hasEmail: Boolean(c.email),
});

export default async function NewBookingPage({
  searchParams,
}: PageProps<"/panel/citas/nueva">) {
  await connection();
  const { membership } = await requireMembership();
  const tenant = await tenantContext(membership.tenant);
  const query = await searchParams;
  const tz = tenant.timeZone;
  const today = zonedParts(new Date(), tz).date;
  const lastDay = addDays(today, tenant.panelMaxDaysAhead);

  // Hidden services cannot be booked, from the panel either.
  const services = (await eventTypes.list(tenant.id)).filter((s) => s.active);
  const service =
    services.find((s) => s.id === one(query.servicio)) ?? services[0];
  const asked = one(query.fecha) ?? "";
  const chosenDate =
    isLocalDate(asked) && asked >= today && asked <= lastDay ? asked : null;
  const clientId = one(query.cliente) ?? "";

  const [fixed, all] = await Promise.all([
    clientId
      ? contacts
          .get(tenant.id, clientId)
          .then(({ contact }) => contact)
          .catch(() => null)
      : null,
    clientId ? ([] as ContactSummary[]) : contacts.list(tenant.id),
  ]);
  const options = all
    .map(toOption)
    .sort((a, b) => a.name.localeCompare(b.name, "es"));

  // With no day chosen yet, open on the first day that has free times.
  let date = chosenDate ?? today;
  let slots = service ? await booking().staffSlots(tenant, service, date) : [];
  for (let i = 1; service && !chosenDate && slots.length === 0 && i < 14; i++) {
    const next = addDays(today, i);
    const found = await booking().staffSlots(tenant, service, next);
    if (found.length > 0) {
      date = next;
      slots = found;
    }
  }
  const noon = zonedToUtc(date, 12 * 60, tz) ?? new Date();
  const changeContact = new URLSearchParams({
    ...(service ? { servicio: service.id } : {}),
    fecha: date,
  });

  return (
    <>
      <p className="mb-2 text-sm">
        <Link
          href={fixed ? `/panel/clientes/${fixed.id}` : "/panel"}
          className="link inline-flex min-h-9 items-center"
        >
          ← {fixed ? fixed.name : "Citas"}
        </Link>
      </p>
      <PageHeader
        title="Nueva cita"
        description={`Para quien llama o viene en persona. Horas libres dentro de tu horario, hasta ${tenant.panelMaxDaysAhead} días vista (lo cambias en Marca y ajustes).`}
      />
      {!service ? (
        <div className="card p-8 text-center">
          <p className="font-semibold">No tienes servicios visibles.</p>
          <p className="mt-1 text-ink-soft">
            Cada cita es de un servicio, y los ocultos no se pueden reservar.{" "}
            <Link href="/panel/servicios" className="link">
              Ir a servicios
            </Link>
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <DayPicker
            action="/panel/citas/nueva"
            date={date}
            min={today}
            max={lastDay}
            hidden={fixed ? { cliente: fixed.id } : {}}
          >
            <label className="block">
              <span className="label">Servicio</span>
              <select
                name="servicio"
                defaultValue={service.id}
                className="input"
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} · {s.durationMinutes} min
                  </option>
                ))}
              </select>
            </label>
          </DayPicker>
          <NewBookingForm
            // A new day or service starts a clean form.
            key={`${service.id}-${date}`}
            eventTypeId={service.id}
            dayLabel={`${service.title} · ${formatLongDate(noon, tz)}`}
            slots={slots.map((s) => ({
              value: s.toISOString(),
              label: formatClock(s, tz),
            }))}
            fixedContact={fixed ? toOption(fixed) : null}
            contacts={options}
            changeContactHref={`/panel/citas/nueva?${changeContact}`}
          />
        </div>
      )}
    </>
  );
}
