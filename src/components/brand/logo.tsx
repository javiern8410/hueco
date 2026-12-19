import Link from "next/link";
import { product } from "@/config/product";

// Expancube symbol (same drawing as expancube-web): the product signs as "de Expancube".
export function ExpancubeSymbol({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <rect x="6" y="74" width="20" height="20" rx="6" fill="#FFA078" />
      <rect x="30" y="42" width="28" height="28" rx="8" fill="#6681DB" />
      <rect x="30" y="74" width="28" height="20" rx="6" fill="#86A0EC" />
      <rect x="62" y="6" width="32" height="32" rx="9" fill="#A8BDF7" />
      <rect x="62" y="42" width="32" height="52" rx="9" fill="#3450B0" />
    </svg>
  );
}

export function ProductLogo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5">
      <ExpancubeSymbol className="size-7" />
      <span className="font-display text-xl font-bold tracking-tight text-brand-900">
        {product.name}
      </span>
    </Link>
  );
}
