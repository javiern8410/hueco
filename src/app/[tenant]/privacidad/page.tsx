import type { Metadata } from "next";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { TenantFooter, TenantHeader } from "@/components/tenant-header";
import { TenantTheme } from "@/components/tenant-theme";
import { product } from "@/config/product";
import { MANAGE_LINK_DAYS } from "@/modules/scheduling";
import { tenantBySlug } from "../data";

export const metadata: Metadata = {
  title: "Privacidad",
  robots: { index: false },
};

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="space-y-3">
    <h2 className="pt-4 text-2xl">{title}</h2>
    {children}
  </section>
);

/** What RGPD art. 13 requires, with the business's own settings. */
async function Privacy({
  params,
}: {
  params: PageProps<"/[tenant]/privacidad">["params"];
}) {
  const { tenant: slug } = await params;
  const tenant = await tenantBySlug(slug);
  const { legal } = tenant;
  const mail = (
    <a href={`mailto:${legal.privacyEmail}`} className="link break-words">
      {legal.privacyEmail}
    </a>
  );
  return (
    <TenantTheme color={tenant.brandColor} className="flex flex-1 flex-col">
      <div className="h-2" style={{ background: "var(--tenant)" }} />
      <main className="mx-auto w-full max-w-2xl flex-1 space-y-4 px-6 py-12">
        <TenantHeader tenant={tenant} />
        <h1 className="pt-4 text-4xl">Cómo usamos tus datos</h1>

        <Block title="Quién responde de ellos">
          <p>
            {legal.name}, con NIF {legal.taxId} y domicilio en {legal.address}.
            Escríbenos a {mail} para cualquier asunto de privacidad.
          </p>
          {legal.dpo ? (
            <p>Delegado de protección de datos: {legal.dpo}.</p>
          ) : null}
        </Block>

        <Block title="Para qué los usamos y por qué podemos">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong>
                Gestionar tu cita, recordártela y avisarte de cambios.
              </strong>{" "}
              Es necesario para prestarte el servicio que pides (artículo 6.1.b
              del RGPD).
            </li>
            <li>
              <strong>Enviarte ofertas y novedades por correo.</strong> Solo si
              lo aceptas y lo confirmas (artículo 6.1.a). Puedes darte de baja
              cuando quieras desde el enlace que te enviamos o escribiéndonos;
              no afecta a tus citas ni a lo enviado antes.
            </li>
            <li>
              <strong>Evitar reservas falsas o masivas.</strong> Tenemos un
              interés legítimo en que la agenda no se llene de citas inventadas
              (artículo 6.1.f). Para ello se cuentan los intentos con un código
              calculado a partir de tu dirección IP y tu correo, que se borra en
              un máximo de 24 horas.
            </li>
          </ul>
          <p>
            El nombre y el correo son obligatorios para reservar en línea: sin
            ellos no podemos darte cita ni avisarte. El teléfono y los
            comentarios son opcionales. No tomamos decisiones automatizadas
            sobre ti.
          </p>
          <p>
            Si no reservaste tú en línea, tus datos nos los diste al pedir la
            cita por otra vía, como el teléfono o en persona.
          </p>
        </Block>

        <Block title="Quién más los trata">
          <p>
            Usamos {product.name}, el servicio de agenda de Expancube, que los
            trata por encargo nuestro con estos proveedores de Estados Unidos:
            Vercel (aplicación), Databricks, por Neon (base de datos, alojada en
            Fráncfort) y Plus Five Five, por Resend (envío de correos). Pueden
            tratar datos en Estados Unidos con las garantías del RGPD: el Marco
            de Privacidad de Datos UE-EE. UU., cuando el proveedor está
            certificado, o las cláusulas contractuales tipo de la Comisión
            Europea. Puedes pedirnos una copia.
          </p>
          <p>No vendemos tus datos ni los cedemos, salvo obligación legal.</p>
        </Block>

        <Block title="Cuánto tiempo los guardamos">
          <p>
            Los borramos {tenant.retentionMonths} meses después de tu última
            cita. Cuando los borramos o los corregimos, la ley obliga a
            conservar los anteriores bloqueados hasta 3 años, solo a disposición
            de jueces, fiscales y administraciones. Después se destruyen.
          </p>
          <p>
            El enlace para ver tu cita deja de funcionar {MANAGE_LINK_DAYS} días
            después de ella.
          </p>
        </Block>

        <Block title="Tus derechos">
          <p>
            Puedes pedirnos ver tus datos, corregirlos, borrarlos, limitar su
            uso, llevártelos a otro sitio u oponerte a que los usemos por
            interés legítimo. Escríbenos a {mail}. Respondemos en un mes como
            máximo, salvo casos complejos, en los que te avisaremos.
          </p>
          <p>
            Si crees que no lo hacemos bien, puedes reclamar ante la Agencia
            Española de Protección de Datos en{" "}
            <a href="https://www.aepd.es" className="link">
              www.aepd.es
            </a>
            .
          </p>
        </Block>

        <Block title="Cookies">
          <p>
            Para reservar no instalamos ninguna cookie en tu navegador. Solo si
            tocas el interruptor de modo oscuro, tu navegador recuerda esa
            elección (no es una cookie y no sale de tu dispositivo).
          </p>
        </Block>
        <p className="pt-6">
          <Link href={`/${tenant.slug}`} className="btn btn-secondary">
            Volver a los servicios
          </Link>
        </p>
      </main>
      <TenantFooter tenant={tenant} />
    </TenantTheme>
  );
}

export default function Page(props: PageProps<"/[tenant]/privacidad">) {
  return (
    <Suspense fallback={<main className="flex-1" />}>
      <Privacy params={props.params} />
    </Suspense>
  );
}
