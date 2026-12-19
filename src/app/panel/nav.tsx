"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarIcon,
  ClockIcon,
  ListIcon,
  PaletteIcon,
  UsersIcon,
} from "@/components/icons";

const items = [
  {
    href: "/panel",
    label: "Citas",
    icon: CalendarIcon,
    tone: "bg-brand-100 text-brand-700",
  },
  {
    href: "/panel/servicios",
    label: "Servicios",
    icon: ListIcon,
    tone: "bg-sun-100 text-sun-700",
  },
  {
    href: "/panel/disponibilidad",
    label: "Horario",
    icon: ClockIcon,
    tone: "bg-mint-100 text-mint-700",
  },
  {
    href: "/panel/clientes",
    label: "Clientes",
    icon: UsersIcon,
    tone: "bg-grape-100 text-grape-700",
  },
  {
    href: "/panel/ajustes",
    label: "Marca y ajustes",
    icon: PaletteIcon,
    tone: "bg-rose-100 text-rose-700",
  },
];

export function PanelNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Panel"
      className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 md:flex-col md:overflow-visible"
    >
      {items.map(({ href, label, icon: ItemIcon, tone }) => {
        const active =
          href === "/panel" ? pathname === "/panel" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`group flex items-center gap-3 whitespace-nowrap rounded-xl px-2.5 py-2 font-medium transition-colors ${
              active
                ? "bg-white text-ink shadow-sm ring-1 ring-line"
                : "text-ink-soft hover:bg-white/70 hover:text-ink"
            }`}
          >
            <span
              className={`grid size-8 place-items-center rounded-lg transition-transform group-hover:scale-110 ${tone}`}
            >
              <ItemIcon className="size-[1.1rem]" />
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
