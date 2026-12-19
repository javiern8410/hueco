import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { requireMembership } from "@/auth/session";
import { formatShortDateTime } from "@/lib/format";
import { ContactNotFoundError, contacts } from "@/modules/scheduling";
import { statusOf } from "../../citas/status";
import { PageHeader } from "../../page-header";
import { NotesForm } from "../notes-form";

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
  const { guardado } = await searchParams;
  const { contact, bookings } = await contacts
    .get(membership.tenant.id, id)
    .catch((error) => {
      if (error instanceof ContactNotFoundError) notFound();
      throw error;
    });
  const tz = membership.tenant.timeZone;
  const now = new Date();

  const confirmed = bookings.filter((b) => b.status === "confirmed");
  const done = confirmed.filter((b) => b.startsAt <= now);
  const upcoming = confirmed.filter((b) => b.startsAt > now);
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
        }
      />
      {guardado ? (
        <p
          role="status"
          className="mb-4 rounded-lg bg-mint-100 px-3 py-2 text-sm text-success"
        >
          Datos guardados.
        </p>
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
        <section className="card p-5">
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
        <section className="card p-5">
          <NotesForm id={contact.id} notes={contact.notes ?? ""} />
        </section>
      </div>
    </>
  );
}
