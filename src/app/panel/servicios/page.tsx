import type { Metadata } from "next";
import Link from "next/link";
import { requireMembership } from "@/auth/session";
import { durationLabel } from "@/lib/format";
import { describeLocation, eventTypes } from "@/modules/scheduling";
import { PageHeader } from "../page-header";

export const metadata: Metadata = { title: "Servicios" };

const TONES = [
  "border-t-brand-500",
  "border-t-mint-500",
  "border-t-sun-400",
  "border-t-grape-500",
  "border-t-rose-500",
  "border-t-peach-400",
];

export default async function EventTypesPage({
  searchParams,
}: PageProps<"/panel/servicios">) {
  const { membership } = await requireMembership();
  const { bienvenida } = await searchParams;
  const list = await eventTypes.list(membership.tenant.id);

  return (
    <>
      <PageHeader
        title="Servicios"
        description="Lo que tus clientes pueden reservar: duración, lugar y reglas de cada uno."
        actions={
          <Link href="/panel/servicios/nuevo" className="btn btn-primary">
            Nuevo servicio
          </Link>
        }
      />
      {bienvenida && list.length === 0 ? (
        <div className="card mb-6 border-brand-200 bg-brand-50 p-5">
          <p className="font-semibold">Tu agenda está creada.</p>
          <p className="text-ink-soft">
            Siguiente paso: crea tu primer servicio. Ya te hemos puesto un
            horario de lunes a viernes, de 9 a 14 y de 16 a 19; puedes cambiarlo
            en{" "}
            <Link href="/panel/disponibilidad" className="link">
              Horario
            </Link>
            .
          </p>
        </div>
      ) : null}
      {list.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="font-semibold">Aún no tienes servicios.</p>
          <p className="mt-1 text-ink-soft">
            Por ejemplo: “Primera visita, 30 minutos, en persona”.
          </p>
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.map((item, index) => (
            <li
              key={item.id}
              className={`card flex min-w-0 flex-col gap-2 border-t-4 p-5 ${TONES[index % TONES.length]}`}
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-xl">{item.title}</h2>
                <span
                  className={`badge shrink-0 ${item.active ? "badge-success" : "badge-muted"}`}
                >
                  {item.active ? "Visible" : "Oculto"}
                </span>
              </div>
              <p className="text-sm text-ink-soft">
                {durationLabel(item.durationMinutes)}
                {item.price ? ` · ${item.price}` : ""}
                {describeLocation(item) ? ` · ${describeLocation(item)}` : ""}
              </p>
              {item.active && !item.price ? (
                <p className="rounded-lg bg-sun-100 px-3 py-2 text-sm">
                  Falta el precio: hasta que lo pongas, tus clientes no pueden
                  reservarlo.
                </p>
              ) : null}
              <p className="truncate text-sm text-ink-soft">
                /{membership.tenant.slug}/{item.slug}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Link
                  href={`/panel/servicios/${item.id}`}
                  className="btn btn-secondary btn-sm"
                >
                  Editar
                </Link>
                {item.active ? (
                  <Link
                    href={`/${membership.tenant.slug}/${item.slug}`}
                    className="btn btn-secondary btn-sm"
                    target="_blank"
                  >
                    Ver página
                  </Link>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
