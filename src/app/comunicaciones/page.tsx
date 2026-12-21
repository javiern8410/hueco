import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { TenantFooter, TenantHeader } from "@/components/tenant-header";
import { TenantTheme } from "@/components/tenant-theme";
import { FormMessage } from "@/components/ui/form-message";
import { ConsentLinkError, consent } from "@/modules/scheduling";
import { tenants } from "@/modules/tenancy";
import { AnswerForm } from "./answer-form";

export const metadata: Metadata = {
  title: "Correos comerciales",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

async function Consent({
  searchParams,
}: {
  searchParams: PageProps<"/comunicaciones">["searchParams"];
}) {
  await connection();
  const { t, hecho } = await searchParams;
  const token = typeof t === "string" ? t : "";
  const request = await consent()
    .forLink(token)
    .catch((error) => {
      if (error instanceof ConsentLinkError) return null;
      throw error;
    });
  if (!request)
    return (
      <main className="mx-auto w-full max-w-xl flex-1 px-6 py-16">
        <h1 className="text-3xl">Este enlace ya no es válido</h1>
        <p className="mt-3">
          Si quieres darte de baja o cambiar tus datos, escribe al negocio. Su
          correo está en su página de reservas.
        </p>
      </main>
    );
  const tenant = await tenants.byId(request.tenantId);
  return (
    <TenantTheme color={tenant.brandColor} className="flex flex-1 flex-col">
      <div className="h-2" style={{ background: "var(--tenant)" }} />
      <main className="mx-auto w-full max-w-xl flex-1 space-y-6 px-6 py-12">
        <TenantHeader tenant={tenant} />
        <div className="card space-y-4 p-6">
          <h1 className="text-3xl">Correos de {tenant.name}</h1>
          {hecho === "alta" && request.given ? (
            <FormMessage
              status="ok"
              message="Hecho: has aceptado recibirlos."
            />
          ) : null}
          {hecho === "baja" && !request.given ? (
            <FormMessage
              status="ok"
              message="Hecho: no recibirás más ofertas ni novedades."
            />
          ) : null}
          {request.given ? (
            <>
              <p>
                Has aceptado recibir ofertas y novedades por correo. Puedes
                darte de baja cuando quieras.
              </p>
              <AnswerForm token={token} answer="no" />
            </>
          ) : request.canConfirm ? (
            <>
              <p>Confirma solo si es lo que quieres:</p>
              <blockquote className="border-l-4 border-[var(--tenant)] pl-4">
                {request.text}
              </blockquote>
              <AnswerForm token={token} answer="yes" />
              <p className="hint">
                Si no quieres, cierra esta página: no recibirás nada. No afecta
                a tus citas.
              </p>
            </>
          ) : (
            <p>
              No recibes ofertas ni novedades de {tenant.name}. Los avisos de
              tus citas te siguen llegando.
            </p>
          )}
        </div>
      </main>
      <TenantFooter tenant={tenant} />
    </TenantTheme>
  );
}

export default function Page(props: PageProps<"/comunicaciones">) {
  return (
    <Suspense fallback={<main className="flex-1" />}>
      <Consent searchParams={props.searchParams} />
    </Suspense>
  );
}
