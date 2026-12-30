import type { Metadata } from "next";
import Link from "next/link";
import { requireMembership } from "@/auth/session";
import { env } from "@/lib/env";
import { tenants } from "@/modules/tenancy";
import { PageHeader } from "../page-header";
import { BrandingForm } from "./branding-form";

export const metadata: Metadata = { title: "Marca y ajustes" };

export default async function SettingsPage() {
  const { user, membership } = await requireMembership();
  const t = membership.tenant;
  const members = await tenants.members(t.id);
  const publicUrl = `${env().NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/${t.slug}`;
  const roles = {
    owner: "Propietario",
    admin: "Administrador",
    member: "Miembro",
  } as const;

  return (
    <>
      <PageHeader
        title="Marca y ajustes"
        description={
          <>
            Tu página de reservas:{" "}
            <Link href={`/${t.slug}`} className="link" target="_blank">
              {publicUrl}
            </Link>{" "}
            ·{" "}
            <Link href="/panel/compartir" className="link">
              Compartir
            </Link>
          </>
        }
      />
      <BrandingForm
        ownerEmail={user.email}
        defaults={{
          name: t.name,
          brandColor: t.brandColor,
          logoUrl: t.logoUrl ?? "",
          welcomeMessage: t.welcomeMessage ?? "",
          notifyEmail: t.notifyEmail ?? "",
          panelMaxDaysAhead: String(t.panelMaxDaysAhead),
          remindersEnabled: t.remindersEnabled ? "on" : "",
        }}
      />
      <section className="card mt-6 flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="min-w-0">
          <h2 className="text-xl">Datos legales y privacidad</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Quién responde de los datos de tus clientes, cuánto los guardas, tu
            contrato y la copia completa de tu negocio.
          </p>
        </div>
        <Link href="/panel/ajustes/legal" className="btn btn-secondary">
          Abrir
        </Link>
      </section>
      <section className="card mt-6 p-5">
        <h2 className="mb-3 text-xl">Equipo</h2>
        <ul className="divide-y divide-line text-sm">
          {members.map((m) => (
            <li key={m.userId} className="flex justify-between py-2">
              <span>
                <strong>{m.name}</strong> · {m.email}
              </span>
              <span className="text-ink-soft">{roles[m.role]}</span>
            </li>
          ))}
        </ul>
        <p className="hint mt-3">
          El panel anota quién crea, cambia o descarga los datos de un cliente.
          Informa de ello a tu equipo.
        </p>
        <Link href="/panel/equipo/acceso" className="btn btn-secondary mt-3">
          Invitar y gestionar el acceso
        </Link>
      </section>
    </>
  );
}
