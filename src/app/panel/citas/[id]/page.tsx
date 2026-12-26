import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { requireMembership } from "@/auth/session";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatClock, formatLongDate } from "@/lib/format";
import { tenantContext } from "@/lib/tenant-context";
import { BookingNotFoundError, booking, resources } from "@/modules/scheduling";
import { cancelBookingAction } from "../../actions";
import { PageHeader } from "../../page-header";
import { setAttendanceAction } from "../actions";
import { statusOf } from "../status";
import { BookingNoteForm } from "./booking-note-form";
import { ChangeResourceForm } from "./change-resource-form";

export const metadata: Metadata = { title: "Cita" };

export default async function BookingPage({
  params,
  searchParams,
}: PageProps<"/panel/citas/[id]">) {
  await connection();
  const { membership } = await requireMembership();
  const tenant = await tenantContext(membership.tenant);
  const { id } = await params;
  const { creada, cambiada } = await searchParams;
  const { booking: b, eventType } = await booking()
    .get(tenant, id)
    .catch((error) => {
      if (error instanceof BookingNotFoundError) notFound();
      throw error;
    });
  const tz = tenant.timeZone;
  const now = new Date();
  const status = statusOf(b, now);
  const team = await resources.list(tenant);
  // With one chair there is nothing to show or choose.
  const several = team.length > 1;
  const resource = team.find((r) => r.id === b.resourceId);
  const others =
    several && status.key === "upcoming"
      ? await booking().resourcesFor(tenant, b.id)
      : [];
  const notice = creada ? "Cita creada." : cambiada ? "Hora cambiada." : null;
  // Clients told who attends them hear about a change.
  const tellsClient =
    Boolean(b.attendee.email) && (await booking().withWhom(tenant, b)) !== null;

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/panel" className="link inline-flex min-h-9 items-center">
          ← Citas
        </Link>
      </p>
      <PageHeader
        title={b.attendee.name}
        description={
          <>
            {eventType.title} ·{" "}
            <span className="first-letter:uppercase">
              {formatLongDate(b.startsAt, tz)}
            </span>
            , {formatClock(b.startsAt, tz)}–{formatClock(b.endsAt, tz)}
          </>
        }
        actions={
          b.contactId ? (
            <Link
              href={`/panel/clientes/${b.contactId}`}
              className="btn btn-secondary"
            >
              Ver ficha del cliente
            </Link>
          ) : null
        }
      />
      {notice ? (
        <p
          role="status"
          className="mb-4 rounded-lg bg-mint-100 px-3 py-2 text-sm text-success"
        >
          {notice}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <section className="card p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl">Detalles</h2>
              <span className={`badge ${status.badge}`}>{status.label}</span>
            </div>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[9rem_1fr]">
              <dt className="text-ink-soft">Contacto</dt>
              <dd className="break-words">
                {b.attendee.email ? (
                  <a href={`mailto:${b.attendee.email}`} className="link">
                    {b.attendee.email}
                  </a>
                ) : null}
                {b.attendee.email && b.attendee.phone ? " · " : null}
                {b.attendee.phone ? (
                  <a
                    href={`tel:${b.attendee.phone.replace(/\s/g, "")}`}
                    className="link"
                  >
                    {b.attendee.phone}
                  </a>
                ) : null}
              </dd>
              {several ? (
                <>
                  <dt className="text-ink-soft">Puesto</dt>
                  <dd>
                    {resource?.name ?? "—"}
                    {resource && !resource.active ? " (de baja)" : null}
                  </dd>
                </>
              ) : null}
              <dt className="text-ink-soft">Origen</dt>
              <dd>
                {b.source === "panel"
                  ? "Creada desde el panel"
                  : "Reservada por el cliente en tu página"}
              </dd>
              {b.notes ? (
                <>
                  <dt className="text-ink-soft">Nota del cliente</dt>
                  <dd>“{b.notes}”</dd>
                </>
              ) : null}
              {b.cancelReason ? (
                <>
                  <dt className="text-ink-soft">Motivo</dt>
                  <dd className="text-danger">{b.cancelReason}</dd>
                </>
              ) : null}
            </dl>
          </section>

          {status.key === "upcoming" ? (
            <section className="card space-y-4 p-5">
              <h2 className="text-xl">Cambios</h2>
              <div className="flex flex-wrap items-start gap-2">
                <Link
                  href={`/panel/citas/${b.id}/cambiar`}
                  className="btn btn-primary"
                >
                  Cambiar hora
                </Link>
                <details className="text-sm open:basis-full">
                  <summary className="btn btn-danger cursor-pointer list-none">
                    Cancelar cita
                  </summary>
                  <form
                    action={cancelBookingAction}
                    className="mt-3 flex max-w-md flex-col gap-2"
                  >
                    <input type="hidden" name="id" value={b.id} />
                    <label className="label" htmlFor={`reason-${b.id}`}>
                      Motivo (se envía al cliente)
                    </label>
                    <input
                      id={`reason-${b.id}`}
                      name="reason"
                      className="input"
                      maxLength={500}
                    />
                    <p className="hint">
                      No escribas datos de salud ni otra información delicada.
                    </p>
                    <SubmitButton
                      className="btn btn-danger btn-sm"
                      pendingLabel="Cancelando…"
                    >
                      Confirmar cancelación
                    </SubmitButton>
                  </form>
                </details>
              </div>
              {several ? (
                <ChangeResourceForm
                  id={b.id}
                  options={others.map((r) => ({ id: r.id, name: r.name }))}
                  tellsClient={tellsClient}
                  requested={b.resourceRequested}
                />
              ) : null}
            </section>
          ) : null}

          {status.key === "done" || status.key === "no_show" ? (
            <section className="card space-y-3 p-5">
              <h2 className="text-xl">Asistencia</h2>
              <p className="text-sm text-ink-soft">
                {status.key === "done"
                  ? "Si el cliente no se presentó, márcalo: se cuenta como ausencia en su ficha."
                  : "Marcada como ausencia. Si fue un error, deshazlo."}
              </p>
              <form action={setAttendanceAction}>
                <input type="hidden" name="id" value={b.id} />
                <input
                  type="hidden"
                  name="attended"
                  value={status.key === "no_show" ? "yes" : "no"}
                />
                <SubmitButton
                  className="btn btn-secondary"
                  pendingLabel="Guardando…"
                >
                  {status.key === "no_show"
                    ? "Sí vino (deshacer)"
                    : "Marcar «No vino»"}
                </SubmitButton>
              </form>
            </section>
          ) : null}
        </div>

        <section className="card h-fit p-5">
          <BookingNoteForm id={b.id} note={b.internalNote ?? ""} />
        </section>
      </div>
    </>
  );
}
