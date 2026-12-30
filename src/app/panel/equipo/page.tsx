import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { requireMembership } from "@/auth/session";
import { SubmitButton } from "@/components/ui/submit-button";
import { product } from "@/config/product";
import { resourceInitials, resourceTone } from "@/lib/resource-tone";
import { tenantContext } from "@/lib/tenant-context";
import {
  eventTypes,
  MAX_RESOURCE_NAME,
  type ResourceView,
  resources,
} from "@/modules/scheduling";
import { canManage, team } from "@/modules/tenancy";
import { PageHeader } from "../page-header";
import {
  createResourceAction,
  moveResourceAction,
  reactivateResourceAction,
  setClientChoiceAction,
} from "./actions";
import { ResourceForm } from "./resource-form";

export const metadata: Metadata = { title: "Equipo y puestos" };

const citas = (n: number) => (n === 1 ? "1 cita" : `${n} citas`);

function servicesLabel(r: ResourceView, titles: Map<string, string>) {
  if (r.services.length === 0) return "Todos los servicios";
  return r.services
    .map((id) => titles.get(id))
    .filter(Boolean)
    .join(", ");
}

export default async function TeamPage({
  searchParams,
}: PageProps<"/panel/equipo">) {
  await connection();
  const { membership } = await requireMembership();
  const tenant = await tenantContext(membership.tenant);
  const { eliminado, eleccion } = await searchParams;
  const choosing = membership.tenant.clientsChooseResource;
  const [list, services, people] = await Promise.all([
    resources.list(tenant),
    eventTypes.list(tenant.id),
    team.members(tenant.id),
  ]);
  const titles = new Map(services.map((s) => [s.id, s.title]));
  const manager = canManage(membership.role);
  const active = list.filter((r) => r.active);
  const inactive = list.filter((r) => !r.active);

  return (
    <>
      <PageHeader
        title="Equipo y puestos"
        description="Cada persona o sillón tiene su propia agenda: dos citas a la misma hora caben si son en puestos distintos. Con un solo puesto, todo funciona como siempre."
      />
      {eliminado || eleccion ? (
        <p
          role="status"
          className="mb-4 rounded-lg bg-mint-100 px-3 py-2 text-sm text-success"
        >
          {eliminado ? "Puesto eliminado." : "Guardado."}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
        <section aria-labelledby="active-resources">
          <h2 id="active-resources" className="sr-only">
            Puestos activos
          </h2>
          <ol className="card divide-y divide-line">
            {active.map((r, index) => (
              <li
                key={r.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={`grid size-10 shrink-0 place-items-center rounded-xl font-semibold ${resourceTone(index)}`}
                  >
                    {resourceInitials(r.name)}
                  </span>
                  <div className="min-w-0 text-sm">
                    <p className="text-base font-semibold break-words">
                      {r.name}
                    </p>
                    <p className="text-ink-soft">
                      {r.kind === "person" ? "Persona" : "Puesto"} ·{" "}
                      {r.days ? "Horario propio" : "Horario del negocio"} ·{" "}
                      {servicesLabel(r, titles)}
                    </p>
                    <p className="text-ink-soft">
                      {r.pending > 0
                        ? `${citas(r.pending)} pendientes`
                        : "Sin citas pendientes"}
                      {r.timeOff.length > 0
                        ? ` · ${r.timeOff.length === 1 ? "1 periodo libre" : `${r.timeOff.length} periodos libres`}`
                        : ""}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {manager && active.length > 1 ? (
                    <>
                      <form action={moveResourceAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="step" value="up" />
                        <SubmitButton
                          className="btn btn-secondary btn-sm"
                          pendingLabel="…"
                          disabled={index === 0}
                          aria-label={`Subir ${r.name}`}
                        >
                          ↑
                        </SubmitButton>
                      </form>
                      <form action={moveResourceAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="step" value="down" />
                        <SubmitButton
                          className="btn btn-secondary btn-sm"
                          pendingLabel="…"
                          disabled={index === active.length - 1}
                          aria-label={`Bajar ${r.name}`}
                        >
                          ↓
                        </SubmitButton>
                      </form>
                    </>
                  ) : null}
                  <Link
                    href={`/panel/equipo/${r.id}`}
                    className="btn btn-secondary btn-sm"
                  >
                    {manager ? "Editar" : "Ver"}
                  </Link>
                </div>
              </li>
            ))}
          </ol>

          {inactive.length > 0 ? (
            <section className="mt-8" aria-labelledby="inactive-resources">
              <h2 id="inactive-resources" className="text-xl">
                De baja
              </h2>
              <p className="mt-1 text-sm text-ink-soft">
                No reciben citas nuevas. Sus citas pasadas y pendientes siguen
                en pie.
              </p>
              <ul className="card mt-4 divide-y divide-line">
                {inactive.map((r) => (
                  <li
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold break-words">{r.name}</p>
                      <p className="text-ink-soft">
                        {r.pending > 0
                          ? `${citas(r.pending)} pendientes`
                          : "Sin citas pendientes"}
                      </p>
                    </div>
                    {manager ? (
                      <form action={reactivateResourceAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <SubmitButton
                          className="btn btn-secondary btn-sm"
                          pendingLabel="Activando…"
                        >
                          Volver a activar
                        </SubmitButton>
                      </form>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </section>

        <div className="space-y-6 self-start">
          <Link
            href="/panel/equipo/acceso"
            className="card group flex items-center gap-4 p-5 transition-colors hover:border-[var(--color-brand-300)]"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-peach-100 font-display text-lg font-bold text-peach-800">
              {people.length}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Acceso al panel</span>
              <span className="block text-sm text-ink-soft">
                {people.length === 1
                  ? "Solo tú. Invita a tu equipo para que entre con su cuenta."
                  : `${people.length} personas entran con su cuenta. Invitar, roles y quitar acceso.`}
              </span>
            </span>
            <span
              aria-hidden="true"
              className="text-xl transition-transform group-hover:translate-x-0.5"
            >
              →
            </span>
          </Link>
          <section className="card p-5" aria-labelledby="client-choice">
            <h2 id="client-choice" className="mb-1 text-lg">
              En tu página de reservas
            </h2>
            {manager ? (
              <form action={setClientChoiceAction} className="space-y-4">
                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    name="clientsChoose"
                    defaultChecked={choosing}
                    className="mt-1 size-5 shrink-0 accent-primary"
                  />
                  <span>
                    Tus clientes eligen con quién
                    <span className="hint block">
                      Se les pregunta «¿Con quién?», con «Me da igual» marcado,
                      y el nombre sale en su cita y en sus correos. Solo si hay
                      más de un puesto que haga el servicio. Si lo quitas,{" "}
                      {product.name}
                      reparte las citas y no dice nombres.
                    </span>
                    <span className="hint mt-1 block">
                      Tu página de reservas es pública: avisa antes a tu equipo
                      de que su nombre saldrá en ella. Si alguien prefiere que
                      no, ponle un alias o «Puesto 2».
                    </span>
                  </span>
                </label>
                <SubmitButton className="btn btn-secondary">
                  Guardar
                </SubmitButton>
              </form>
            ) : (
              <p className="text-sm text-ink-soft">
                {choosing
                  ? "Tus clientes eligen con quién al reservar."
                  : `${product.name} reparte las citas: tus clientes no eligen con quién.`}
              </p>
            )}
          </section>
          {manager ? (
            <section className="card p-5" aria-labelledby="add-resource">
              <h2 id="add-resource" className="mb-1 text-lg">
                Añadir
              </h2>
              <p className="mb-4 text-sm text-ink-soft">
                Empieza con el horario del negocio y todos los servicios; luego
                puedes cambiarlos.
              </p>
              <ResourceForm
                action={createResourceAction}
                nameMax={MAX_RESOURCE_NAME}
                submitLabel="Añadir"
              />
            </section>
          ) : null}
        </div>
      </div>
    </>
  );
}
