import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { asInvitee, requireUser } from "@/auth/session";
import { AuthShell } from "@/components/auth-shell";
import { env } from "@/lib/env";
import { legalReady, ROLE_LABELS, team, tenants } from "@/modules/tenancy";
import { AcceptButton } from "../invitacion/accept-button";
import { LegalStep } from "./legal-step";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Da de alta tu negocio" };

async function Onboarding() {
  const user = await requireUser();
  const membership = await tenants.membershipOf(user.id);
  if (membership) {
    if (legalReady(membership.tenant)) redirect("/panel");
    return <LegalStep email={user.email} membership={membership} />;
  }
  const host = new URL(env().NEXT_PUBLIC_APP_URL).host;
  const invited = await team.pendingFor(asInvitee(user));
  return (
    <>
      <h1 className="mb-1 text-3xl">Hola, {user.name.split(" ")[0]}</h1>
      {invited.length > 0 ? (
        <>
          <p className="mb-4 text-ink-soft">
            {invited.length === 1
              ? "Te han invitado a un panel."
              : "Te han invitado a estos paneles. Una cuenta trabaja en un solo negocio."}
          </p>
          <ul className="mb-8 space-y-3">
            {invited.map(({ invitation, tenant }) => (
              <li key={invitation.id} className="card p-4">
                <p className="font-display text-lg font-bold">{tenant.name}</p>
                <p className="mb-3 text-sm text-ink-soft">
                  {invitation.invitedByName} te invita como{" "}
                  {ROLE_LABELS[invitation.role].toLowerCase()}. Verás sus citas
                  y los datos de sus clientes.
                </p>
                <AcceptButton id={invitation.id} tenantName={tenant.name} />
              </li>
            ))}
          </ul>
          <h2 className="mb-1 text-xl">¿O das de alta tu propio negocio?</h2>
        </>
      ) : null}
      <p className="mb-6 text-ink-soft">
        Cuéntanos cómo se llama tu negocio. Podrás cambiar el nombre, el logo y
        el color después.
      </p>
      <OnboardingForm appHost={host} />
    </>
  );
}

export default function OnboardingPage() {
  return (
    <AuthShell>
      <Suspense fallback={<p className="text-ink-soft">Cargando…</p>}>
        <Onboarding />
      </Suspense>
    </AuthShell>
  );
}
