import type { Metadata } from "next";
import Link from "next/link";
import { requireMembership } from "@/auth/session";
import { formatLongDate } from "@/lib/format";
import { canManage, ROLE_LABELS, team } from "@/modules/tenancy";
import { PageHeader } from "../../page-header";
import { revokeInvitationAction } from "./actions";
import { ROLE_HELP } from "./role-help";
import { InviteForm, RemoveMember, ResendButton, RoleForm } from "./team-forms";

export const metadata: Metadata = { title: "Acceso al panel" };

const ROLE_TONE = {
  owner: "bg-brand-100 text-brand-700",
  admin: "bg-grape-100 text-grape-700",
  member: "bg-mint-100 text-mint-700",
} as const;

export default async function TeamAccessPage({
  searchParams,
}: PageProps<"/panel/equipo/acceso">) {
  const { user, membership } = await requireMembership();
  const { tenant, role } = membership;
  const manager = canManage(role);
  const { quitado } = await searchParams;
  const [members, invitations] = await Promise.all([
    team.members(tenant.id),
    manager ? team.invitations(membership) : [],
  ]);

  return (
    <>
      <PageHeader
        title="Acceso al panel"
        description={`Quién puede entrar en el panel de ${tenant.name}. Cada persona entra con su propia cuenta.`}
        actions={
          <Link href="/panel/equipo" className="btn btn-secondary">
            Volver a Equipo
          </Link>
        }
      />
      {quitado ? (
        <p
          role="status"
          className="mb-4 rounded-lg bg-mint-100 px-3 py-2 text-sm text-success"
        >
          Acceso quitado: esa persona ya no puede entrar en tu panel.
        </p>
      ) : null}
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-4">
          <section aria-labelledby="people" className="card p-5 md:p-6">
            <h2 id="people" className="mb-3 text-xl">
              Personas ({members.length})
            </h2>
            <ul className="divide-y divide-line">
              {members.map((m) => {
                const self = m.userId === user.id;
                const canRemove =
                  manager &&
                  !self &&
                  m.role !== "owner" &&
                  !(role === "admin" && m.role === "admin");
                return (
                  <li key={m.userId} className="flex flex-wrap gap-3 py-3">
                    <span
                      aria-hidden="true"
                      className={`grid size-10 shrink-0 place-items-center rounded-full font-display font-bold ${ROLE_TONE[m.role]}`}
                    >
                      {m.name.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">
                        {m.name}
                        {self ? (
                          <span className="font-normal text-ink-soft">
                            {" "}
                            (tú)
                          </span>
                        ) : null}
                      </p>
                      <p className="text-sm break-all text-ink-soft">
                        {m.email}
                      </p>
                      {canRemove ? (
                        <RemoveMember userId={m.userId} name={m.name} />
                      ) : null}
                    </div>
                    <div className="self-start">
                      {role === "owner" && m.role !== "owner" ? (
                        <RoleForm
                          userId={m.userId}
                          name={m.name}
                          role={m.role}
                        />
                      ) : (
                        <span className={`badge ${ROLE_TONE[m.role]}`}>
                          {ROLE_LABELS[m.role]}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {manager && invitations.length > 0 ? (
            <section aria-labelledby="pending" className="card p-5 md:p-6">
              <h2 id="pending" className="mb-3 text-xl">
                Invitaciones pendientes
              </h2>
              <ul className="divide-y divide-line">
                {invitations.map((i) => (
                  <li
                    key={i.id}
                    className="flex flex-wrap items-center gap-2 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold break-all">{i.email}</p>
                      <p className="text-sm text-ink-soft">
                        {ROLE_LABELS[i.role]} · caduca el{" "}
                        {formatLongDate(i.expiresAt, tenant.timeZone)}
                      </p>
                    </div>
                    <ResendButton id={i.id} />
                    <form action={revokeInvitationAction}>
                      <input type="hidden" name="id" value={i.id} />
                      <button
                        type="submit"
                        className="btn btn-secondary btn-sm"
                      >
                        Anular
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby="roles" className="card p-5 md:p-6">
            <h2 id="roles" className="mb-3 text-lg">
              Qué puede hacer cada rol
            </h2>
            <dl className="grid gap-3 text-sm">
              <div>
                <dt className="font-semibold">Propietario</dt>
                <dd className="text-ink-soft">
                  Todo, también los datos legales, el contrato y los roles. Solo
                  hay uno: quien dio de alta el negocio.
                </dd>
              </div>
              <div>
                <dt className="font-semibold">Administrador</dt>
                <dd className="text-ink-soft">{ROLE_HELP.admin}</dd>
              </div>
              <div>
                <dt className="font-semibold">Miembro</dt>
                <dd className="text-ink-soft">{ROLE_HELP.member}</dd>
              </div>
            </dl>
            <p className="hint mt-3">
              El panel anota quién crea, cambia o descarga los datos de un
              cliente, y quién da o quita el acceso. Informa de ello a tu
              equipo.
            </p>
          </section>
        </div>

        {manager ? (
          <section aria-labelledby="invite" className="card p-5 md:p-6">
            <h2 id="invite" className="mb-1 text-xl">
              Invitar a alguien
            </h2>
            <p className="mb-4 text-sm text-ink-soft">
              Le llega un correo con un enlace que caduca en 7 días.
            </p>
            <InviteForm />
          </section>
        ) : null}
      </div>
    </>
  );
}
