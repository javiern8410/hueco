import Link from "next/link";
import { Suspense } from "react";
import { TenantFooter, TenantMark } from "@/components/tenant-header";
import { TenantTheme } from "@/components/tenant-theme";
import { durationLabel } from "@/lib/format";
import { describeLocation, eventTypes } from "@/modules/scheduling";
import { tenantBySlug } from "./data";

async function TenantPage({
  params,
}: {
  params: PageProps<"/[tenant]">["params"];
}) {
  const { tenant: slug } = await params;
  const tenant = await tenantBySlug(slug);
  const services = (await eventTypes.list(tenant.id)).filter(
    (s) => s.active && s.price,
  );

  return (
    <TenantTheme color={tenant.brandColor} className="flex flex-1 flex-col">
      <div className="h-2" style={{ background: "var(--tenant)" }} />
      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-12">
        <header className="mb-8 flex flex-col items-center gap-3 text-center">
          <TenantMark tenant={tenant} size="lg" />
          <h1 className="text-4xl">{tenant.name}</h1>
          {tenant.welcomeMessage ? (
            <p className="max-w-lg whitespace-pre-line text-ink-soft">
              {tenant.welcomeMessage}
            </p>
          ) : null}
        </header>
        {services.length === 0 ? (
          <p className="card p-8 text-center text-ink-soft">
            Ahora mismo no hay citas disponibles para reservar online.
          </p>
        ) : (
          <ul className="space-y-3">
            {services.map((service) => (
              <li key={service.id}>
                <Link
                  href={`/${tenant.slug}/${service.slug}`}
                  className="card flex items-center justify-between gap-4 p-5 transition-colors hover:border-[var(--tenant)]"
                >
                  <span>
                    <span className="block text-lg font-semibold">
                      {service.title}
                    </span>
                    <span className="block text-sm text-ink-soft">
                      {durationLabel(service.durationMinutes)} · {service.price}
                      {describeLocation(service)
                        ? ` · ${describeLocation(service)}`
                        : ""}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="text-2xl"
                    style={{ color: "var(--tenant)" }}
                  >
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
      <TenantFooter tenant={tenant} />
    </TenantTheme>
  );
}

export default function Page(props: PageProps<"/[tenant]">) {
  return (
    <Suspense fallback={<main className="flex-1" />}>
      <TenantPage params={props.params} />
    </Suspense>
  );
}
