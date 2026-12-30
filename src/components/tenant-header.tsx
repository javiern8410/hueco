import Link from "next/link";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { product } from "@/config/product";
import type { Tenant } from "@/modules/tenancy";

export function TenantMark({
  tenant,
  size = "md",
}: {
  tenant: Tenant;
  size?: "md" | "lg";
}) {
  const box = size === "lg" ? "size-14 text-2xl" : "size-10 text-lg";
  return tenant.logoUrl ? (
    // biome-ignore lint/performance/noImgElement: small image served by src/app/logo
    <img
      src={tenant.logoUrl}
      alt={`Logo de ${tenant.name}`}
      className={`${box} rounded-xl object-contain`}
    />
  ) : (
    <span
      aria-hidden="true"
      className={`${box} grid place-items-center rounded-xl font-bold`}
      style={{ background: "var(--tenant)", color: "var(--tenant-text)" }}
    >
      {tenant.name.charAt(0).toUpperCase()}
    </span>
  );
}

/**
 * The band in the business color at the top of its pages (docs/diseno.md,
 * section 9): a link back to the business and whatever the page puts below.
 * The content after it overlaps the band by 40 px (-mt-10).
 */
export function TenantBand({
  tenant,
  children,
  width = "max-w-3xl",
}: {
  tenant: Tenant;
  children: ReactNode;
  width?: string;
}) {
  return (
    <header className="tenant-hero relative overflow-hidden rounded-b-[2rem] px-5 pt-5 pb-16 md:pt-8 md:pb-20">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-16 size-60 rounded-full border-[30px] border-current opacity-10"
      />
      <div className={`relative mx-auto ${width}`}>
        <Link
          href={`/${tenant.slug}`}
          className="inline-flex min-h-11 items-center gap-2.5 rounded-full pr-3 font-semibold"
        >
          <span className="rounded-xl bg-surface p-0.5">
            <TenantMark tenant={tenant} />
          </span>
          <span>
            <span className="sr-only">Volver a </span>
            {tenant.name}
          </span>
        </Link>
        {children}
      </div>
    </header>
  );
}

export function TenantHeader({ tenant }: { tenant: Tenant }) {
  return (
    <Link href={`/${tenant.slug}`} className="inline-flex items-center gap-3">
      <TenantMark tenant={tenant} />
      <span className="font-display text-xl font-bold">{tenant.name}</span>
    </Link>
  );
}

/** Who the visitor is dealing with (LSSI-CE art. 10) and their privacy page. */
export function TenantFooter({ tenant }: { tenant: Tenant }) {
  const { legal } = tenant;
  return (
    <footer className="px-6 py-8 text-center text-sm text-ink-soft">
      {legal ? (
        <>
          <p className="mx-auto max-w-2xl break-words">
            {legal.name} · NIF {legal.taxId} · {legal.address}
            {legal.extra ? ` · ${legal.extra}` : ""} ·{" "}
            <a href={`mailto:${legal.privacyEmail}`} className="underline">
              {legal.privacyEmail}
            </a>
          </p>
          <p>
            <Link
              href={`/${tenant.slug}/privacidad`}
              className="inline-flex min-h-11 items-center font-semibold hover:underline"
            >
              Privacidad
            </Link>
          </p>
        </>
      ) : null}
      <p>
        Reservas con{" "}
        <Link
          href="/"
          target="_blank"
          className="font-semibold hover:underline"
        >
          {product.name}
        </Link>{" "}
        ·{" "}
        <Link
          href="/legal/aviso-legal"
          target="_blank"
          className="hover:underline"
        >
          Aviso legal de {product.name}
        </Link>
      </p>
      <ThemeToggle withLabel className="mt-2" />
    </footer>
  );
}
