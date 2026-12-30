import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { signOutAction } from "@/app/(auth)/actions";
import { asInvitee, currentUser } from "@/auth/session";
import { AuthShell } from "@/components/auth-shell";
import { maskEmail, ROLE_LABELS, team, tenants } from "@/modules/tenancy";
import { AcceptButton } from "../accept-button";

export const metadata: Metadata = {
  title: "Invitación",
  // The address holds the secret: never send it to another site.
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

async function InvitationView({
  params,
  searchParams,
}: PageProps<"/invitacion/[id]">) {
  await connection();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const token = typeof query.t === "string" ? query.t : "";
  const found = await team.byLink(id, token);
  if (!found)
    return (
      <>
        <h1 className="mb-2 text-3xl">Esta invitación ya no vale</h1>
        <p className="text-ink-soft">
          Caducó, se anuló o ya se usó. Pide a quien te invitó que te la
          reenvíe.
        </p>
        <Link href="/entrar" className="btn btn-secondary mt-6">
          Ir a entrar
        </Link>
      </>
    );

  const { invitation, tenant } = found;
  const role = ROLE_LABELS[invitation.role].toLowerCase();
  const user = await currentUser();
  const intro = (
    <>
      <p className="mb-1 font-semibold text-ink-soft">Invitación</p>
      <h1 className="mb-2 text-3xl">Únete al panel de {tenant.name}</h1>
      <p className="mb-6 text-ink-soft">
        {invitation.invitedByName} te invita a entrar como {role}. Podrás ver y
        gestionar sus citas y los datos de sus clientes.
      </p>
    </>
  );

  if (!user)
    return (
      <>
        {intro}
        <p className="mb-4">
          Para aceptar, entra o crea tu cuenta con{" "}
          <strong>{maskEmail(invitation.email)}</strong>, el correo donde te ha
          llegado. Al entrar verás la invitación.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Link href="/registro" className="btn btn-primary">
            Crear cuenta
          </Link>
          <Link href="/entrar" className="btn btn-secondary">
            Ya tengo cuenta
          </Link>
        </div>
      </>
    );

  const invitee = asInvitee(user);
  const membership = await tenants.membershipOf(user.id);
  let body: React.ReactNode;
  if (membership?.tenant.id === tenant.id)
    body = (
      <Link href="/panel" className="btn btn-primary">
        Ya estás dentro: abrir el panel
      </Link>
    );
  else if (invitee.email.toLowerCase() !== invitation.email)
    body = (
      <>
        <p className="mb-4">
          Has entrado como <strong className="break-all">{user.email}</strong>,
          pero la invitación es para{" "}
          <strong>{maskEmail(invitation.email)}</strong>. Sal y entra con la
          cuenta de ese correo.
        </p>
        <form action={signOutAction}>
          <button type="submit" className="btn btn-secondary">
            Salir
          </button>
        </form>
      </>
    );
  else if (membership)
    body = (
      <p>
        Tu cuenta ya pertenece a {membership.tenant.name}, y cada cuenta trabaja
        en un solo negocio. Pide a {tenant.name} que te invite con otro correo.
      </p>
    );
  else if (!invitee.emailVerified)
    body = (
      <p>Confirma tu correo con el enlace que te enviamos y vuelve aquí.</p>
    );
  else body = <AcceptButton id={invitation.id} tenantName={tenant.name} />;

  return (
    <>
      {intro}
      {body}
    </>
  );
}

export default function InvitationPage(props: PageProps<"/invitacion/[id]">) {
  return (
    <AuthShell>
      <Suspense fallback={<p className="text-ink-soft">Cargando…</p>}>
        <InvitationView {...props} />
      </Suspense>
    </AuthShell>
  );
}
