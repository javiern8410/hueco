import Link from "next/link";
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
    // biome-ignore lint/performance/noImgElement: arbitrary tenant URL, no next/image domain config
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

export function PoweredBy() {
  return (
    <p className="py-8 text-center text-sm text-ink-soft">
      Reservas con{" "}
      <Link href="/" className="font-semibold hover:underline">
        Hueco
      </Link>
    </p>
  );
}
