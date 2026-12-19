import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { requireMembership } from "@/auth/session";
import { formatClock, formatLongDate } from "@/lib/format";
import { tenantContext } from "@/lib/tenant-context";
import {
  addDays,
  BookingNotFoundError,
  booking,
  isLocalDate,
  STAFF_MAX_DAYS_AHEAD,
  zonedParts,
  zonedToUtc,
} from "@/modules/scheduling";
import { PageHeader } from "../../../page-header";
import { DayPicker } from "../../day-picker";
import { statusOf } from "../../status";
import { RescheduleForm } from "./reschedule-form";

export const metadata: Metadata = { title: "Cambiar hora" };

export default async function ReschedulePage({
  params,
  searchParams,
}: PageProps<"/panel/citas/[id]/cambiar">) {
  await connection();
  const { membership } = await requireMembership();
  const tenant = await tenantContext(membership.tenant);
  const { id } = await params;
  const { fecha } = await searchParams;
  const { booking: b, eventType } = await booking()
    .get(tenant, id)
    .catch((error) => {
      if (error instanceof BookingNotFoundError) notFound();
      throw error;
    });
  const tz = tenant.timeZone;
  const today = zonedParts(new Date(), tz).date;
  const lastDay = addDays(today, STAFF_MAX_DAYS_AHEAD - 1);
  const current = zonedParts(b.startsAt, tz).date;
  const asked = typeof fecha === "string" ? fecha : "";
  const date =
    isLocalDate(asked) && asked >= today && asked <= lastDay
      ? asked
      : // ISO dates sort as text: the later of the booking's day and today.
        [current, today].sort()[1];
  const movable = statusOf(b, new Date()).key === "upcoming";
  const slots = movable
    ? await booking().staffSlots(tenant, eventType, date, b.id)
    : [];
  const noon = zonedToUtc(date, 12 * 60, tz) ?? b.startsAt;

  return (
    <>
      <p className="mb-2 text-sm">
        <Link
          href={`/panel/citas/${b.id}`}
          className="link inline-flex min-h-9 items-center"
        >
          ← Cita de {b.attendee.name}
        </Link>
      </p>
      <PageHeader
        title="Cambiar hora"
        description={
          <>
            {eventType.title} con {b.attendee.name}. Ahora:{" "}
            {formatLongDate(b.startsAt, tz)}, {formatClock(b.startsAt, tz)}.
          </>
        }
      />
      {!movable ? (
        <div className="card p-8 text-center">
          <p className="font-semibold">Esta cita ya no se puede cambiar.</p>
          <p className="mt-1 text-ink-soft">
            Solo se cambian las citas confirmadas que aún no han empezado.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <DayPicker
            action={`/panel/citas/${b.id}/cambiar`}
            date={date}
            min={today}
            max={lastDay}
          />
          <RescheduleForm
            key={date}
            id={b.id}
            dayLabel={formatLongDate(noon, tz)}
            // Its current time is not a change.
            slots={slots
              .filter((s) => s.getTime() !== b.startsAt.getTime())
              .map((s) => ({
                value: s.toISOString(),
                label: formatClock(s, tz),
              }))}
            canEmail={Boolean(b.attendee.email)}
          />
        </div>
      )}
    </>
  );
}
