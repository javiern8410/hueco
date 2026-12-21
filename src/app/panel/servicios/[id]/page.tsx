import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireMembership } from "@/auth/session";
import { SubmitButton } from "@/components/ui/submit-button";
import { env } from "@/lib/env";
import {
  booking,
  EventTypeNotFoundError,
  eventTypes,
} from "@/modules/scheduling";
import { PageHeader } from "../../page-header";
import { deleteEventTypeAction } from "../actions";
import { EventTypeForm } from "../event-type-form";

export const metadata: Metadata = { title: "Editar servicio" };

export default async function EditEventTypePage({
  params,
}: PageProps<"/panel/servicios/[id]">) {
  const { membership } = await requireMembership();
  const { id } = await params;
  const item = await eventTypes.get(membership.tenant.id, id).catch((error) => {
    if (error instanceof EventTypeNotFoundError) notFound();
    throw error;
  });
  const pending = await booking().pendingForEventType(
    membership.tenant.id,
    item.id,
  );
  const base = `${new URL(env().NEXT_PUBLIC_APP_URL).host}/${membership.tenant.slug}`;

  return (
    <>
      <PageHeader title={item.title} />
      <EventTypeForm
        publicBase={base}
        pendingBookings={pending}
        defaults={{
          id: item.id,
          title: item.title,
          slug: item.slug,
          description: item.description ?? "",
          price: item.price ?? "",
          durationMinutes: String(item.durationMinutes),
          locationType: item.locationType,
          locationValue: item.locationValue ?? "",
          bufferBeforeMinutes: String(item.bufferBeforeMinutes),
          bufferAfterMinutes: String(item.bufferAfterMinutes),
          minNoticeHours: String(item.minNoticeMinutes / 60),
          maxDaysAhead: String(item.maxDaysAhead),
          slotIntervalMinutes: item.slotIntervalMinutes
            ? String(item.slotIntervalMinutes)
            : "",
          active: item.active,
        }}
      />
      <details className="card mt-10 p-5">
        <summary className="cursor-pointer font-semibold text-danger">
          Eliminar servicio
        </summary>
        <p className="mt-2 text-sm text-ink-soft">
          Si ya tiene citas, lo ocultamos en vez de borrarlo para no perder el
          historial.
        </p>
        {pending > 0 ? (
          <p
            role="note"
            className="mt-2 rounded-lg bg-sun-100 px-3 py-2 text-sm text-ink"
          >
            Tiene{" "}
            {pending === 1 ? "1 cita pendiente" : `${pending} citas pendientes`}
            : se ocultará en lugar de borrarse y esas citas no se cancelan.
          </p>
        ) : null}
        <form action={deleteEventTypeAction} className="mt-3">
          <input type="hidden" name="id" value={item.id} />
          <SubmitButton
            className="btn btn-danger btn-sm"
            pendingLabel="Eliminando…"
          >
            Sí, eliminar
          </SubmitButton>
        </form>
      </details>
    </>
  );
}
