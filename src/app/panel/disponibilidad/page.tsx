import type { Metadata } from "next";
import { requireMembership } from "@/auth/session";
import { tenantContext } from "@/lib/tenant-context";
import { availability, formatTime, WEEKDAYS } from "@/modules/scheduling";
import { PageHeader } from "../page-header";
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

export default async function AvailabilityPage() {
  const { membership } = await requireMembership();
  const schedule = await availability.get(
    await tenantContext(membership.tenant),
  );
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
    </>
  );
}
