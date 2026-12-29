import Link from "next/link";
import { product } from "@/config/product";

/**
 * Product symbol (Guardahora): a G of Expancube's rounded pieces (stem, top
 * bar, bottom bar and the elbow rising on the right). The peach piece sits
 * where the G's crossbar goes: the hour kept for you. Same family of pieces
 * as Expancube, own drawing. Drawn in docs/marca/logo-guardahora.html
 * (option A). The component keeps its internal name.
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
  const [stem, bars, elbow] = inverted
    ? ["fill-[#A8BDF7]", "fill-[#CAD7FF]", "fill-[#86A0EC]"]
    : [
        "fill-[#3450B0] dark:fill-[#A8BDF7]",
        "fill-[#6681DB] dark:fill-[#CAD7FF]",
        "fill-[#A8BDF7] dark:fill-[#86A0EC]",
      ];
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <rect x="6" y="6" width="27" height="88" rx="9" className={stem} />
      <rect x="37" y="6" width="57" height="24" rx="8" className={bars} />
      <rect x="37" y="70" width="29" height="24" rx="8" className={bars} />
      <rect x="70" y="44" width="24" height="50" rx="8" className={elbow} />
      <rect x="44" y="44" width="22" height="22" rx="7" fill="#FFA078" />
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
