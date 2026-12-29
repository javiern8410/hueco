import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { requireMembership } from "@/auth/session";
import { product } from "@/config/product";
import { formatShortDateTime } from "@/lib/format";
import {
  ACTIVITY_LABELS,
  ContactNotFoundError,
  contacts,
  requestExpired,
} from "@/modules/scheduling";
import { canManage } from "@/modules/tenancy";
import { statusOf } from "../../citas/status";
import { PageHeader } from "../../page-header";
import { restrictContactAction } from "../actions";
import { NotesForm } from "../notes-form";
import { ConsentForm } from "./consent-form";
import { EraseForm } from "./erase-form";

export const metadata: Metadata = { title: "Ficha de cliente" };

const dateFormat = (timeZone: string) =>
  new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone,
  });

export default async function ContactPage({
  params,
  searchParams,
}: PageProps<"/panel/clientes/[id]">) {
  await connection();
  const { membership } = await requireMembership();
  const { id } = await params;
  const { guardado, fusionada } = await searchParams;
  const tenantId = membership.tenant.id;
  const {
    contact,
    bookings,
    activity,
    consent: consentLog,
  } = await contacts.get(tenantId, id).catch((error) => {
    if (error instanceof ContactNotFoundError) notFound();
    throw error;
  });
  const manager = canManage(membership.role);
  const duplicates = manager ? await contacts.duplicatesOf(tenantId, id) : [];
  const tz = membership.tenant.timeZone;
  const now = new Date();

  const confirmed = bookings.filter((b) => b.status === "confirmed");
  const done = confirmed.filter((b) => b.startsAt <= now);
  const upcoming = confirmed.filter((b) => b.startsAt > now);
  const pending = confirmed.filter((b) => b.endsAt > now).length;
  const consent = contact.marketingConsent;
  const restricted = contact.restrictedAt !== null;
  // Newest first: waiting only if the last thing that happened was asking.
  const asked =
    !consent.given &&
    consentLog[0]?.kind === "requested" &&
    consentLog[0].email === contact.email &&
    !requestExpired(consentLog[0], now)
      ? consentLog[0]
      : null;
  const noShows = bookings.filter((b) => b.status === "no_show").length;
  const cancelled = bookings.filter((b) => b.status === "cancelled").length;
  const lastVisit = done[0]?.startsAt ?? null; // history is newest first
  const nextVisit = upcoming.at(-1)?.startsAt ?? null;
  const day = dateFormat(tz);
  const stats = [
    { label: "Realizadas", value: String(done.length) },
    { label: "Próximas", value: String(upcoming.length) },
    { label: "No vino", value: String(noShows), alert: noShows > 0 },
    { label: "Canceladas", value: String(cancelled) },
    { label: "Cliente desde", value: day.format(contact.createdAt) },
  ];

  return (
    <>
      <p className="mb-2 text-sm">
        <Link
          href="/panel/clientes"
          className="link inline-flex min-h-9 items-center"
        >
          ← Clientes
        </Link>
      </p>
      <PageHeader
        title={contact.name}
        description={
          <>
            {contact.email ? (
              <a href={`mailto:${contact.email}`} className="link">
                {contact.email}
              </a>
            ) : null}
            {contact.email && contact.phone ? " · " : null}
            {contact.phone ? (
              <a
                href={`tel:${contact.phone.replace(/\s/g, "")}`}
                className="link"
              >
                {contact.phone}
              </a>
            ) : null}
          </>
        }
        actions={
          restricted ? null : (
            <>
              <Link
                href={`/panel/clientes/${contact.id}/editar`}
                className="btn btn-secondary"
              >
                Editar datos
              </Link>
              <Link
                href={`/panel/citas/nueva?cliente=${contact.id}`}
                className="btn btn-primary"
              >
                Nueva cita
              </Link>
            </>
          )
        }
      />
      {restricted ? (
        <div
          role="note"
          className="mb-4 rounded-lg bg-sun-100 px-4 py-3 text-sm"
        >
          <p className="font-semibold">Uso de los datos limitado</p>
          <p className="mt-1">
            Guarda la ficha, pero no la uses ni la cambies hasta resolver la
            petición del cliente. Sus citas pendientes siguen en pie.
          </p>
        </div>
      ) : null}
      {guardado ? (
        <p
          role="status"
          className="mb-4 rounded-lg bg-mint-100 px-3 py-2 text-sm text-success"
        >
          Datos guardados.
        </p>
      ) : null}
      {fusionada ? (
        <p
          role="status"
          className="mb-4 rounded-lg bg-mint-100 px-3 py-2 text-sm text-success"
        >
          Fichas fusionadas. Todas sus citas están ahora en esta ficha.
        </p>
      ) : null}
      {duplicates.length > 0 ? (
        <div
          role="note"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sun-100 px-4 py-3 text-sm"
        >
          <p>
            Puede que esta persona tenga otra ficha:{" "}
            {duplicates.map((d, i) => (
              <span key={d.id}>
                {i > 0 ? ", " : null}
                <Link href={`/panel/clientes/${d.id}`} className="link">
                  {d.name}
                </Link>
              </span>
            ))}
            .
          </p>
          <Link
            href={`/panel/clientes/${contact.id}/fusionar`}
            className="btn btn-secondary btn-sm"
          >
            Revisar y fusionar
          </Link>
        </div>
      ) : null}
      {contact.tags.length > 0 ? (
        <ul
          aria-label="Etiquetas"
          className="-mt-2 mb-6 flex flex-wrap gap-1.5"
        >
          {contact.tags.map((t) => (
            <li key={t}>
              <Link
                href={`/panel/clientes?etiqueta=${encodeURIComponent(t)}`}
                className="badge badge-tag hover:underline"
              >
                {t}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      <section
        aria-label="Resumen"
        className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
      >
        {stats.map((stat) => (
          <div
            key={stat.label}
            className={`card p-4 ${stat.label === "Cliente desde" ? "col-span-2 sm:col-span-1" : ""}`}
          >
            <p
              className={`font-display text-2xl font-bold tabular-nums ${stat.alert ? "text-danger" : ""}`}
            >
              {stat.value}
            </p>
            <p className="text-sm text-ink-soft">{stat.label}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <section className="card self-start p-5">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl">Historial de citas</h2>
            <p className="text-sm text-ink-soft">
              {nextVisit
                ? `Próxima: ${formatShortDateTime(nextVisit, tz)}`
                : lastVisit
                  ? `Última visita: ${formatShortDateTime(lastVisit, tz)}`
                  : null}
            </p>
          </div>
          {bookings.length === 0 ? (
            <p className="text-ink-soft">
              Todavía no tiene citas. Crea una con «Nueva cita» o espera a que
              reserve en tu página.
            </p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {bookings.map((b) => {
                const status = statusOf(b, now);
                return (
                  <li key={b.id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        href={`/panel/citas/${b.id}`}
                        className="hover:underline"
                      >
                        <strong>{formatShortDateTime(b.startsAt, tz)}</strong> ·{" "}
                        {b.eventTitle}
                      </Link>
                      <span className={`badge ${status.badge}`}>
                        {status.label}
                      </span>
                    </div>
                    {b.internalNote ? (
                      <p className="mt-1 whitespace-pre-line text-ink-soft">
                        {b.internalNote}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <div className="space-y-6">
          <section className="card p-5">
            {restricted ? (
              <>
                <h2 className="text-lg">Notas internas</h2>
                <p className="mt-2 whitespace-pre-line text-sm">
                  {contact.notes ?? "Sin notas."}
                </p>
              </>
            ) : (
              <NotesForm id={contact.id} notes={contact.notes ?? ""} />
            )}
          </section>

          <section className="card p-5" aria-labelledby="consent-title">
            <h2 id="consent-title" className="text-lg">
              Comunicaciones comerciales
            </h2>
            <p className="mt-2 text-sm">
              {consent.given ? (
                <>
                  <span className="badge badge-success">Acepta</span>{" "}
                  {consent.at
                    ? `desde el ${day.format(consent.at)}, confirmado desde su correo.`
                    : null}
                </>
              ) : (
                <>
                  <span className="badge badge-muted">
                    {asked ? "Pendiente" : "No acepta"}
                  </span>{" "}
                  {asked
                    ? `Se lo preguntamos el ${day.format(asked.createdAt)}. Hasta que lo confirme desde su correo, no le envíes nada comercial.`
                    : consent.at
                      ? `Retirado el ${day.format(consent.at)}.`
                      : "No ha dado permiso."}
                </>
              )}
            </p>
            {restricted ||
            asked ||
            (!consent.given && !contact.email) ? null : (
              <ConsentForm id={contact.id} given={consent.given} />
            )}
            <p className="hint mt-2">
              Ofertas y novedades, solo a quien acepta. Pídeselo solo si te ha
              dicho que las quiere: lo confirma desde su correo. Los avisos de
              sus citas no necesitan permiso.
            </p>
          </section>

          <section className="card p-5" aria-labelledby="activity-title">
            <h2 id="activity-title" className="text-lg">
              Actividad
            </h2>
            {activity.length === 0 ? (
              <p className="mt-2 text-sm text-ink-soft">
                Aquí verás quién crea, cambia o cancela algo de este cliente.
              </p>
            ) : (
              <ol className="mt-2 divide-y divide-line text-sm">
                {activity.map((entry) => (
                  <li key={entry.id} className="py-2">
                    <p>
                      <strong>{ACTIVITY_LABELS[entry.action]}</strong>
                      {entry.detail ? ` · ${entry.detail}` : null}
                    </p>
                    <p className="text-ink-soft">
                      {formatShortDateTime(entry.createdAt, tz)} ·{" "}
                      {entry.actor?.name ?? "El cliente"}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>

      {manager ? (
        <details className="card mt-10 p-5">
          <summary className="cursor-pointer font-semibold">
            Datos y privacidad
          </summary>
          <div className="mt-3 grid gap-6 md:grid-cols-2">
            <div>
              <h3 className="font-semibold">Darle una copia de sus datos</h3>
              <p className="mt-1 text-sm text-ink-soft">
                Tienes un mes para responder. Comprueba antes que quien la pide
                es el cliente y que no lleva datos de otras personas.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a
                  href={`/panel/clientes/${contact.id}/datos`}
                  className="btn btn-secondary btn-sm"
                >
                  Para leer
                </a>
                <a
                  href={`/panel/clientes/${contact.id}/datos?formato=json`}
                  className="btn btn-secondary btn-sm"
                >
                  Para llevárselos (JSON)
                </a>
              </div>
            </div>
            <div>
              <h3 className="font-semibold">Limitar el uso de sus datos</h3>
              <p className="mt-1 text-sm text-ink-soft">
                Si el cliente discute sus datos o su uso, se guardan sin usarlos
                mientras lo resuelves. Tampoco se borran solos.
              </p>
              <form action={restrictContactAction} className="mt-3">
                <input type="hidden" name="id" value={contact.id} />
                <input
                  type="hidden"
                  name="restricted"
                  value={restricted ? "0" : "1"}
                />
                <button type="submit" className="btn btn-secondary btn-sm">
                  {restricted ? "Quitar la limitación" : "Limitar el uso"}
                </button>
              </form>
            </div>
            <div>
              <h3 className="font-semibold">Fusionar con otra ficha</h3>
              <p className="mt-1 text-sm text-ink-soft">
                Si esta persona está dos veces (por ejemplo, una ficha con
                correo y otra solo con teléfono), júntalas en una.
              </p>
              <Link
                href={`/panel/clientes/${contact.id}/fusionar`}
                className="btn btn-secondary btn-sm mt-3"
              >
                Elegir la otra ficha
              </Link>
            </div>
            <div>
              <h3 className="font-semibold text-danger">
                Eliminar cliente y sus datos
              </h3>
              <p className="mt-1 text-sm text-ink-soft">
                Para cuando el cliente pida que borres sus datos. Desaparecen la
                ficha, las notas, la actividad y sus datos en las citas pasadas.
                La ley obliga a guardar una copia bloqueada y cifrada 3 años,
                solo para jueces, fiscales y administraciones: no podrás verla.
                No se puede deshacer. Borra también los correos y archivos que
                tengas fuera de {product.name}.
              </p>
              {pending > 0 ? (
                <p
                  role="note"
                  className="mt-3 rounded-lg bg-sun-100 px-3 py-2 text-sm"
                >
                  Tiene{" "}
                  {pending === 1
                    ? "1 cita pendiente"
                    : `${pending} citas pendientes`}
                  . Cancélalas primero desde el historial de arriba (el cliente
                  recibe el aviso) y luego vuelve aquí.
                </p>
              ) : (
                <EraseForm id={contact.id} name={contact.name} />
              )}
            </div>
          </div>
        </details>
      ) : null}
    </>
  );
}
