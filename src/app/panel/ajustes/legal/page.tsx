import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { requireMembership } from "@/auth/session";
import { product } from "@/config/product";
import { formatShortDateTime } from "@/lib/format";
import { fillIn } from "@/lib/legal-docs";
import { BUSINESS_ACTIVITY_LABELS, contacts } from "@/modules/scheduling";
import { canManage } from "@/modules/tenancy";
import { PageHeader } from "../../page-header";
import { LegalDataForm } from "./legal-data-form";

export const metadata: Metadata = { title: "Datos legales y privacidad" };

export default async function LegalSettingsPage() {
  await connection();
  const { membership } = await requireMembership();
  const { tenant, role } = membership;
  const { legal } = tenant;
  const owner = role === "owner";
  const [blocked, soon, log] = await Promise.all([
    contacts.blockedCount(tenant.id),
    contacts.soonErased(tenant.id, tenant.retentionMonths),
    canManage(role) ? contacts.businessLog(tenant.id, 20) : [],
  ]);
  const day = new Intl.DateTimeFormat("es-ES", {
    dateStyle: "long",
    timeZone: tenant.timeZone,
  });

  return (
    <>
      <p className="mb-2 text-sm">
        <Link
          href="/panel/ajustes"
          className="link inline-flex min-h-9 items-center"
        >
          ← Marca y ajustes
        </Link>
      </p>
      <PageHeader
        title="Datos legales y privacidad"
        description={
          <>
            Tú respondes de los datos de tus clientes; nosotros los tratamos por
            encargo tuyo. Así lo ven ellos:{" "}
            <Link
              href={`/${tenant.slug}/privacidad`}
              className="link"
              target="_blank"
            >
              tu página de privacidad
            </Link>
            .
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <section className="card self-start p-5">
          <h2 className="mb-4 text-xl">Tu negocio</h2>
          {owner ? (
            <LegalDataForm
              defaults={{
                legalName: legal.name,
                taxId: legal.taxId,
                legalAddress: legal.address,
                privacyEmail: legal.privacyEmail,
                legalExtra: legal.extra ?? "",
                dpoContact: legal.dpo ?? "",
                retentionMonths: String(tenant.retentionMonths),
              }}
            />
          ) : (
            <p>
              {legal.name}, NIF {legal.taxId}. {legal.address}. Los datos de un
              cliente se borran {tenant.retentionMonths} meses después de su
              última cita. Solo el propietario puede cambiarlo.
            </p>
          )}
        </section>
        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="text-lg">Contrato</h2>
            <p className="mt-2 text-sm">
              Versión {legal.contractVersion}, aceptada por{" "}
              {legal.contractAcceptedBy} el{" "}
              {day.format(legal.contractAcceptedAt)}.
            </p>
            <a
              href="/panel/ajustes/contrato"
              className="btn btn-secondary btn-sm mt-3"
            >
              Descargar lo que aceptaste
            </a>
          </section>
          <section className="card p-5">
            <h2 className="text-lg">Borrado y bloqueo</h2>
            <p className="mt-2 text-sm">
              {soon === 0
                ? "Ningún cliente cumple el plazo en los próximos 30 días."
                : `En los próximos 30 días se borrarán los datos de ${soon === 1 ? "1 cliente" : `${soon} clientes`} sin citas desde hace ${tenant.retentionMonths} meses.`}
            </p>
            <p className="mt-2 text-sm text-ink-soft">
              Lo que se borra o se corrige queda bloqueado y cifrado 3 años,
              solo para jueces, fiscales y administraciones. Nadie lo ve en el
              panel. Ahora hay{" "}
              {blocked === 1 ? "1 registro" : `${blocked} registros`}.
            </p>
          </section>
          {canManage(role) ? (
            <section className="card p-5">
              <h2 className="text-lg">Copia de tu negocio</h2>
              <p className="mt-2 text-sm text-ink-soft">
                Todos tus datos en un archivo JSON, para guardarlos o
                llevártelos a otro servicio. Lleva datos personales: custódialo
                tú.
              </p>
              <a
                href="/panel/ajustes/exportar"
                className="btn btn-secondary btn-sm mt-3"
              >
                Descargar todo
              </a>
            </section>
          ) : null}
          {canManage(role) ? (
            <section className="card p-5" aria-labelledby="business-log">
              <h2 id="business-log" className="text-lg">
                Registro del negocio
              </h2>
              <p className="mt-2 text-sm text-ink-soft">
                Quién elimina fichas, descarga datos de todos tus clientes o
                cambia el equipo y los puestos. Se guarda 3 años, sin datos de
                los clientes.
              </p>
              {log.length === 0 ? (
                <p className="mt-2 text-sm text-ink-soft">
                  Todavía no hay nada.
                </p>
              ) : (
                <ol className="mt-2 divide-y divide-line text-sm">
                  {log.map((entry) => (
                    <li key={entry.id} className="py-2">
                      <p>
                        <strong>
                          {BUSINESS_ACTIVITY_LABELS[entry.action]}
                        </strong>
                        {entry.detail ? ` · ${entry.detail}` : null}
                      </p>
                      <p className="text-ink-soft">
                        {formatShortDateTime(entry.createdAt, tenant.timeZone)}{" "}
                        · {entry.actor?.name ?? "Limpieza automática"}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          ) : null}
          <section className="card p-5">
            <h2 className="text-lg">Dejar {product.name}</h2>
            <p className="mt-2 text-sm text-ink-soft">
              Escríbenos a {fillIn("{{LEGAL_EMAIL}}")}. Tendrás 30 días para
              descargar tus datos y en los 30 siguientes los eliminamos. Los
              datos bloqueados te los entregamos cifrados o los guardamos hasta
              su fecha, como nos digas.
            </p>
          </section>
        </div>
      </div>
    </>
  );
}
