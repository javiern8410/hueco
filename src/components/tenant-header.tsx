import Link from "next/link";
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
        <Link href="/" className="font-semibold hover:underline">
          {product.name}
        </Link>{" "}
        ·{" "}
        <Link href="/legal/aviso-legal" className="hover:underline">
          Aviso legal de {product.name}
        </Link>
      </p>
      <ThemeToggle withLabel className="mt-2" />
    </footer>
  );
}
