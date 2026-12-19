import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMembership } from "@/auth/session";
import { formatShortDateTime } from "@/lib/format";
import { ContactNotFoundError, contacts } from "@/modules/scheduling";
import { PageHeader } from "../../page-header";
import { NotesForm } from "../notes-form";

export const metadata: Metadata = { title: "Ficha de cliente" };

export default async function ContactPage({
  params,
}: PageProps<"/panel/clientes/[id]">) {
  const { membership } = await requireMembership();
  const { id } = await params;
  const { contact, bookings } = await contacts
    .get(membership.tenant.id, id)
    .catch((error) => {
      if (error instanceof ContactNotFoundError) notFound();
      throw error;
    });
  const tz = membership.tenant.timeZone;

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
            <a href={`mailto:${contact.email}`} className="link">
              {contact.email}
            </a>
            {contact.phone ? (
              <>
                {" · "}
                <a
                  href={`tel:${contact.phone.replace(/\s/g, "")}`}
                  className="link"
                >
                  {contact.phone}
                </a>
              </>
            ) : null}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <section className="card p-5">
          <h2 className="mb-3 text-xl">Historial de citas</h2>
          <ul className="divide-y divide-line text-sm">
            {bookings.map((b) => (
              <li
                key={b.id}
                className="flex flex-wrap justify-between gap-2 py-3"
              >
                <span>
                  <strong>{formatShortDateTime(b.startsAt, tz)}</strong> ·{" "}
                  {b.eventTitle}
                </span>
                <span
                  className={`badge ${
                    b.status === "cancelled"
                      ? "badge-danger"
                      : b.startsAt > new Date()
                        ? "badge-success"
                        : "badge-muted"
                  }`}
                >
                  {b.status === "cancelled"
                    ? "Cancelada"
                    : b.startsAt > new Date()
                      ? "Próxima"
                      : "Realizada"}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className="card p-5">
          <NotesForm id={contact.id} notes={contact.notes ?? ""} />
        </section>
      </div>
    </>
  );
}
