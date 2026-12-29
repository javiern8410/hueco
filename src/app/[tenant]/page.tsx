import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ArrowRightIcon, ClockIcon } from "@/components/icons";
import { TenantFooter, TenantMark } from "@/components/tenant-header";
import { TenantTheme } from "@/components/tenant-theme";
import { durationLabel, formatClock, formatShortDay } from "@/lib/format";
import { tenantContext } from "@/lib/tenant-context";
import {
  addDays,
  booking,
  describeLocation,
  type EventType,
  eventTypes,
  zonedParts,
} from "@/modules/scheduling";
import type { Tenant } from "@/modules/tenancy";
import { tenantBySlug } from "./data";

/** How far ahead "Próximo hueco" looks. */
const NEXT_SLOT_DAYS = 14;

/** "hoy, 18:30" · "mañana, 10:00" · "jue, 31 dic, 10:00" */
function whenLabel(slot: Date, tz: string): string {
  const today = zonedParts(new Date(), tz).date;
  const day = zonedParts(slot, tz).date;
  const clock = formatClock(slot, tz);
  if (day === today) return `hoy, ${clock}`;
  if (day === addDays(today, 1)) return `mañana, ${clock}`;
  return `${formatShortDay(slot, tz)}, ${clock}`;
}

/** The first free time of a service, streamed in after the list. */
async function NextSlot({
  tenant,
  service,
}: {
  tenant: Tenant;
  service: EventType;
}) {
  await connection();
  const now = new Date();
  const slots = await booking().slots(
    await tenantContext(tenant),
    service,
    now,
    new Date(now.getTime() + NEXT_SLOT_DAYS * 86_400_000),
  );
  const first = slots[0];
  if (!first) return null;
  return (
    <span className="mt-2 flex items-center gap-2 text-sm font-semibold text-ink">
      <span className="tenant-live" aria-hidden="true" />
      Próximo hueco: {whenLabel(first, tenant.timeZone)}
    </span>
  );
}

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
  // One address for every service: say it once, on the band.
  const places = new Set(services.map((s) => describeLocation(s)));
  const sharedPlace = places.size === 1 ? [...places][0] : null;

  return (
    <TenantTheme color={tenant.brandColor} className="flex flex-1 flex-col">
      <header className="tenant-hero relative overflow-hidden rounded-b-[2rem] px-6 pt-10 pb-16 md:pt-14 md:pb-20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full border-[28px] border-current opacity-10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 -left-12 size-44 rounded-full bg-current opacity-[0.07]"
        />
        <div className="relative mx-auto flex max-w-2xl flex-col items-center gap-4 text-center">
          <span className="animate-enter rounded-2xl bg-surface p-1.5 shadow-lg">
            <TenantMark tenant={tenant} size="lg" />
          </span>
          <h1
            className="animate-enter text-4xl text-balance md:text-5xl"
            style={{ animationDelay: "0.06s" }}
          >
            {tenant.name}
          </h1>
          {tenant.welcomeMessage ? (
            <p
              className="animate-enter max-w-lg text-lg whitespace-pre-line"
              style={{ animationDelay: "0.12s" }}
            >
              {tenant.welcomeMessage}
            </p>
          ) : null}
          <ul
            className="animate-enter flex flex-wrap justify-center gap-2"
            style={{ animationDelay: "0.18s" }}
          >
            <li className="tenant-chip">Confirmación al momento</li>
            <li className="tenant-chip">Sin pagar ahora</li>
          </ul>
          {sharedPlace ? (
            <p
              className="animate-enter text-sm font-semibold"
              style={{ animationDelay: "0.22s" }}
            >
              {sharedPlace}
            </p>
          ) : null}
        </div>
      </header>

      <main className="relative mx-auto -mt-8 w-full max-w-2xl flex-1 px-4 pb-12 md:px-6">
        {services.length === 0 ? (
          <p className="card p-8 text-center text-ink-soft shadow-sm">
            Ahora mismo no hay citas disponibles para reservar online.
          </p>
        ) : (
          <section aria-labelledby="services">
            <h2
              id="services"
              className="mb-3 rounded-full bg-surface px-4 py-2 text-center text-sm font-semibold text-ink-soft shadow-sm"
            >
              Elige un servicio
            </h2>
            <ul className="space-y-3">
              {services.map((service, i) => {
                const place = sharedPlace ? null : describeLocation(service);
                return (
                  <li
                    key={service.id}
                    className="animate-enter"
                    style={{ animationDelay: `${0.25 + i * 0.06}s` }}
                  >
                    <Link
                      href={`/${tenant.slug}/${service.slug}`}
                      className="card group flex items-center gap-4 p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-[var(--tenant)] hover:shadow-md active:scale-[0.99] md:p-5"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-lg leading-snug font-semibold">
                          {service.title}
                        </span>
                        <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-soft">
                          <span className="tenant-tint rounded-full px-2.5 py-0.5 font-semibold text-ink">
                            {service.price}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <ClockIcon className="size-4" />
                            {durationLabel(service.durationMinutes)}
                          </span>
                          {place ? <span>{place}</span> : null}
                        </span>
                        <Suspense fallback={null}>
                          <NextSlot tenant={tenant} service={service} />
                        </Suspense>
                      </span>
                      <span
                        aria-hidden="true"
                        className="grid size-10 shrink-0 place-items-center rounded-full transition-transform duration-200 group-hover:translate-x-0.5"
                        style={{
                          background: "var(--tenant)",
                          color: "var(--tenant-text)",
                        }}
                      >
                        <ArrowRightIcon className="size-5" />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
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
