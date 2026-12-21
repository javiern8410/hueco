import { signOutAction } from "@/app/(auth)/actions";
import type { Membership } from "@/modules/tenancy";
import { AcceptContractForm } from "./legal-form";

/** Step 2: who answers for the clients' data, and the contract with us. */
export function LegalStep({
  email,
  membership: { tenant, role },
}: {
  email: string;
  membership: Membership;
}) {
  const { legal } = tenant;
  return (
    <>
      <h1 className="mb-1 text-3xl">
        {legal ? "Hemos cambiado el contrato" : "Datos legales de tu negocio"}
      </h1>
      {role === "owner" ? (
        <>
          <p className="mb-6 text-ink-soft">
            {legal
              ? "Revisa la versión nueva y acéptala para seguir usando el panel. Tu página de reservas sigue funcionando."
              : "Vas a guardar datos de tus clientes. Antes, la ley pide que te identifiques y que firmemos cómo los tratamos por ti."}
          </p>
          <AcceptContractForm
            defaults={{
              legalName: legal?.name ?? "",
              taxId: legal?.taxId ?? "",
              legalAddress: legal?.address ?? "",
              privacyEmail: legal?.privacyEmail ?? email,
              legalExtra: legal?.extra ?? "",
              dpoContact: legal?.dpo ?? "",
              retentionMonths: legal ? String(tenant.retentionMonths) : "36",
            }}
          />
        </>
      ) : (
        <p className="mt-4">
          El propietario de {tenant.name} tiene que aceptar el contrato de
          protección de datos antes de que el equipo pueda entrar en el panel.
        </p>
      )}
      <form action={signOutAction} className="mt-6 text-center">
        <button type="submit" className="link min-h-11 text-sm">
          Cerrar sesión
        </button>
      </form>
    </>
  );
}
