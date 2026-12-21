import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth/session";
import { AuthShell } from "@/components/auth-shell";
import { env } from "@/lib/env";
import { legalReady, tenants } from "@/modules/tenancy";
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
  return (
    <>
      <h1 className="mb-1 text-3xl">Hola, {user.name.split(" ")[0]}</h1>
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
