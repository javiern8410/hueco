import type { Metadata } from "next";
import Link from "next/link";
import { requireMembership } from "@/auth/session";
import { formatShortDateTime } from "@/lib/format";
import { contacts } from "@/modules/scheduling";
import { PageHeader } from "../page-header";

export const metadata: Metadata = { title: "Clientes" };

export default async function ContactsPage({
  searchParams,
}: PageProps<"/panel/clientes">) {
  const { membership } = await requireMembership();
  const { q } = await searchParams;
  const search = typeof q === "string" ? q : "";
  const list = await contacts.list(membership.tenant.id, search);
  const tz = membership.tenant.timeZone;

  return (
    <>
      <PageHeader
        title="Clientes"
        description="Cada persona que reserva tiene su ficha, con su historial y tus notas."
      />
      <form className="mb-5 flex max-w-md gap-2">
        <label htmlFor="q" className="sr-only">
          Buscar cliente
        </label>
        <input
          id="q"
          name="q"
          defaultValue={search}
          placeholder="Buscar por nombre o correo"
          className="input"
        />
        <button type="submit" className="btn btn-secondary">
          Buscar
        </button>
      </form>
      {list.length === 0 ? (
        <div className="card p-8 text-center text-ink-soft">
          {search
            ? "Nadie coincide con la búsqueda."
            : "Aquí aparecerán tus clientes en cuanto reserven su primera cita."}
        </div>
      ) : (
        <>
          {/* Phones: one card per client instead of a five-column table. */}
          <ul className="card divide-y divide-line md:hidden">
            {list.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/panel/clientes/${c.id}`}
                  className="flex items-center justify-between gap-3 p-4"
                >
                  <span className="min-w-0">
                    <span className="block font-semibold">{c.name}</span>
                    <span className="block truncate text-sm text-ink-soft">
                      {c.email}
                    </span>
                    <span className="block text-sm text-ink-soft">
                      {c.nextBookingAt
                        ? `Próxima: ${formatShortDateTime(c.nextBookingAt, tz)}`
                        : c.lastBookingAt
                          ? `Última: ${formatShortDateTime(c.lastBookingAt, tz)}`
                          : null}
                    </span>
                  </span>
                  <span className="badge shrink-0 tabular-nums">
                    {c.bookingsCount} {c.bookingsCount === 1 ? "cita" : "citas"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="card hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-ink-soft">
                <tr>
                  <th className="p-3 font-semibold">Nombre</th>
                  <th className="p-3 font-semibold">Contacto</th>
                  <th className="p-3 font-semibold">Citas</th>
                  <th className="p-3 font-semibold">Próxima</th>
                  <th className="p-3 font-semibold">Última</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.map((c) => (
                  <tr key={c.id}>
                    <td className="p-3 font-semibold">
                      <Link
                        href={`/panel/clientes/${c.id}`}
                        className="hover:underline"
                      >
                        {c.name}
                      </Link>
                    </td>
                    <td className="p-3">
                      {c.email}
                      {c.phone ? (
                        <span className="block text-ink-soft">{c.phone}</span>
                      ) : null}
                    </td>
                    <td className="p-3 tabular-nums">{c.bookingsCount}</td>
                    <td className="p-3">
                      {c.nextBookingAt
                        ? formatShortDateTime(c.nextBookingAt, tz)
                        : "—"}
                    </td>
                    <td className="p-3">
                      {c.lastBookingAt
                        ? formatShortDateTime(c.lastBookingAt, tz)
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
