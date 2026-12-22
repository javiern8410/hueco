import Link from "next/link";
import { product } from "@/config/product";

/**
 * Hueco symbol: an H of Expancube's rounded pieces whose upper gap (the free
 * slot) takes Expancube's peach piece. Own product, same family of pieces.
 * Drawn in docs/marca/logo-propuestas.html (option A).
 */
export function HuecoSymbol({
  className,
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  const [left, right, bar] = inverted
    ? ["#A8BDF7", "#CAD7FF", "#86A0EC"]
    : ["#3450B0", "#6681DB", "#A8BDF7"];
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <rect x="6" y="6" width="29" height="88" rx="9" fill={left} />
      <rect x="65" y="6" width="29" height="88" rx="9" fill={right} />
      <rect x="39" y="55" width="22" height="18" rx="6" fill={bar} />
      <rect x="39" y="17" width="22" height="22" rx="6" fill="#FFA078" />
    </svg>
  );
}

export function ProductLogo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5">
      <HuecoSymbol className="size-7" />
      <span className="font-display text-xl font-bold tracking-tight text-brand-900">
        {product.name}
      </span>
    </Link>
  );
}
