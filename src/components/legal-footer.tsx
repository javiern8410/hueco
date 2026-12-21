import Link from "next/link";
import { product } from "@/config/product";

const links = [
  ["/legal/aviso-legal", "Aviso legal"],
  ["/legal/privacidad", "Privacidad"],
  ["/legal/cookies", "Cookies"],
  ["/legal/condiciones", "Condiciones"],
  ["/legal/contrato-encargado", "Contrato de encargado"],
] as const;

export function LegalFooter() {
  return (
    <footer className="border-t border-line px-6 py-6 text-center text-sm text-ink-soft">
      <nav
        aria-label="Información legal"
        className="mb-2 flex flex-wrap justify-center gap-x-5"
      >
        {links.map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="inline-flex min-h-11 items-center hover:underline"
          >
            {label}
          </Link>
        ))}
      </nav>
      {product.name} es un producto de {product.company}.
    </footer>
  );
}
