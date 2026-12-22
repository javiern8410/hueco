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
  /** Always the light-on-dark colors, for dark blocks in either mode. */
  inverted?: boolean;
}) {
  // Default: follows the page theme (dark mode uses the inverted blues).
  const [left, right, bar] = inverted
    ? ["fill-[#A8BDF7]", "fill-[#CAD7FF]", "fill-[#86A0EC]"]
    : [
        "fill-[#3450B0] dark:fill-[#A8BDF7]",
        "fill-[#6681DB] dark:fill-[#CAD7FF]",
        "fill-[#A8BDF7] dark:fill-[#86A0EC]",
      ];
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <rect x="6" y="6" width="29" height="88" rx="9" className={left} />
      <rect x="65" y="6" width="29" height="88" rx="9" className={right} />
      <rect x="39" y="55" width="22" height="18" rx="6" className={bar} />
      <rect x="39" y="17" width="22" height="22" rx="6" fill="#FFA078" />
    </svg>
  );
}

export function ProductLogo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5">
      <HuecoSymbol className="size-7" />
      <span className="font-display text-xl font-bold tracking-tight text-ink">
        {product.name}
      </span>
    </Link>
  );
}
