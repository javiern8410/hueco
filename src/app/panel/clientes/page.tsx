import type { Metadata } from "next";
import Link from "next/link";
import { requireMembership } from "@/auth/session";
import { formatShortDateTime } from "@/lib/format";
import { contacts } from "@/modules/scheduling";
import { canManage } from "@/modules/tenancy";
import { PageHeader } from "../page-header";

export const metadata: Metadata = { title: "Clientes" };

const listHref = (filters: { q?: string; etiqueta?: string }) => {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.etiqueta) params.set("etiqueta", filters.etiqueta);
  const query = params.toString();
  return query ? `/panel/clientes?${query}` : "/panel/clientes";
};

export default async function ContactsPage({
  searchParams,
}: PageProps<"/panel/clientes">) {
  const { membership } = await requireMembership();
  const { q, etiqueta, eliminado } = await searchParams;
  const search = typeof q === "string" ? q : "";
  const tag = typeof etiqueta === "string" ? etiqueta : "";
  const tenantId = membership.tenant.id;
  const [list, tags] = await Promise.all([
    contacts.list(tenantId, { search, tag }),
    contacts.tags(tenantId),
  ]);
  const tz = membership.tenant.timeZone;
  const filtered = Boolean(search || tag);

  return (
    <>
      <PageHeader
        title="Clientes"
        description="Cada persona que reserva tiene su ficha, con su historial y tus notas."
        actions={
          <>
            {canManage(membership.role) ? (
              <a
                href="/panel/clientes/exportar"
                className="btn btn-secondary"
                download
              >
                Exportar CSV
              </a>
            ) : null}
            <Link href="/panel/clientes/nuevo" className="btn btn-primary">
              Nuevo cliente
            </Link>
          </>
        }
      />
      {eliminado ? (
        <p
          role="status"
          className="mb-4 rounded-lg bg-mint-100 px-3 py-2 text-sm text-success"
        >
          Cliente eliminado. Sus citas pasadas quedan sin datos personales.
        </p>
      ) : null}
      <form className="mb-4 flex max-w-md gap-2">
        <label htmlFor="q" className="sr-only">
          Buscar cliente
        </label>
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={search}
          placeholder="Nombre, correo o teléfono"
          className="input"
        />
        {tag ? <input type="hidden" name="etiqueta" value={tag} /> : null}
        <button type="submit" className="btn btn-secondary">
          Buscar
        </button>
      </form>

      {tags.length > 0 ? (
        <nav
          aria-label="Filtrar por etiqueta"
          className="mb-5 flex flex-wrap items-center gap-2"
        >
          <Link
            href={listHref({ q: search })}
            aria-current={tag ? undefined : "page"}
            className={`btn btn-sm ${tag ? "btn-secondary" : "btn-primary"}`}
          >
            Todos
          </Link>
          {tags.map((t) => {
            const active = t.tag.toLowerCase() === tag.toLowerCase();
            return (
              <Link
                key={t.tag}
                href={listHref({ q: search, etiqueta: active ? "" : t.tag })}
                aria-current={active ? "page" : undefined}
                className={`btn btn-sm ${active ? "btn-primary" : "btn-secondary"}`}
              >
                {t.tag}
                <span className="tabular-nums opacity-70">{t.count}</span>
              </Link>
            );
          })}
        </nav>
      ) : null}

      {list.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="font-semibold">
            {filtered
              ? "Nadie coincide con la búsqueda."
              : "Aún no tienes clientes."}
          </p>
          <p className="mt-1 text-ink-soft">
            {filtered ? (
              <Link href="/panel/clientes" className="link">
                Ver todos los clientes
              </Link>
            ) : (
              "Aparecerán aquí en cuanto reserven su primera cita, o añádelos tú con «Nuevo cliente»."
            )}
          </p>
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
                      {c.email ?? c.phone}
                    </span>
                    <span className="block text-sm text-ink-soft">
                      {c.nextBookingAt
                        ? `Próxima: ${formatShortDateTime(c.nextBookingAt, tz)}`
                        : c.lastBookingAt
                          ? `Última: ${formatShortDateTime(c.lastBookingAt, tz)}`
                          : "Sin citas todavía"}
                    </span>
                    {c.tags.length > 0 ? (
                      <span className="mt-1.5 flex flex-wrap gap-1">
                        {c.tags.map((t) => (
                          <span key={t} className="badge badge-tag">
                            {t}
                          </span>
                        ))}
                      </span>
                    ) : null}
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="badge tabular-nums">
                      {c.bookingsCount}{" "}
                      {c.bookingsCount === 1 ? "cita" : "citas"}
                    </span>
                    {c.noShowCount > 0 ? (
                      <span className="badge badge-danger tabular-nums">
                        {c.noShowCount}{" "}
                        {c.noShowCount === 1 ? "ausencia" : "ausencias"}
                      </span>
                    ) : null}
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
                  <th className="p-3 font-semibold">Ausencias</th>
                  <th className="p-3 font-semibold">Próxima</th>
                  <th className="p-3 font-semibold">Última</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.map((c) => (
                  <tr key={c.id}>
                    <td className="p-3">
                      <Link
                        href={`/panel/clientes/${c.id}`}
                        className="font-semibold hover:underline"
                      >
                        {c.name}
                      </Link>
                      {c.tags.length > 0 ? (
                        <span className="mt-1 flex flex-wrap gap-1">
                          {c.tags.map((t) => (
                            <span key={t} className="badge badge-tag">
                              {t}
                            </span>
                          ))}
                        </span>
                      ) : null}
                    </td>
                    <td className="p-3">
                      {c.email}
                      {c.phone ? (
                        <span
                          className={c.email ? "block text-ink-soft" : "block"}
                        >
                          {c.phone}
                        </span>
                      ) : null}
                    </td>
                    <td className="p-3 tabular-nums">{c.bookingsCount}</td>
                    <td className="p-3 tabular-nums">
                      {c.noShowCount > 0 ? (
                        <span className="badge badge-danger">
                          {c.noShowCount}
                        </span>
                      ) : (
                        <span className="text-ink-soft">0</span>
                      )}
                    </td>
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
          {list.length === 200 ? (
            <p className="hint mt-3">
              Se muestran los 200 primeros. Busca o filtra para encontrar al
              resto.
            </p>
          ) : null}
        </>
      )}
    </>
  );
}
