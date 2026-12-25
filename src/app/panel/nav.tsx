"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarIcon,
  ClockIcon,
  ListIcon,
  PaletteIcon,
  SeatIcon,
  UsersIcon,
} from "@/components/icons";

const items = [
  {
    href: "/panel",
    label: "Citas",
    short: "Citas",
    icon: CalendarIcon,
    tone: "bg-brand-100 text-brand-700",
  },
  {
    href: "/panel/servicios",
    label: "Servicios",
    short: "Servicios",
    icon: ListIcon,
    tone: "bg-sun-100 text-sun-700",
  },
  {
    href: "/panel/disponibilidad",
    label: "Horario",
    short: "Horario",
    icon: ClockIcon,
    tone: "bg-mint-100 text-mint-700",
  },
  {
    href: "/panel/equipo",
    label: "Equipo y puestos",
    short: "Equipo",
    icon: SeatIcon,
    tone: "bg-peach-100 text-peach-800",
  },
  {
    href: "/panel/clientes",
    label: "Clientes",
    short: "Clientes",
    icon: UsersIcon,
    tone: "bg-grape-100 text-grape-700",
  },
  {
    href: "/panel/ajustes",
    label: "Marca y ajustes",
    short: "Marca",
    icon: PaletteIcon,
    tone: "bg-rose-100 text-rose-700",
  },
];

/** Sidebar from lg up; on phones and tablets, a tab bar fixed to the bottom of the screen. */
export function PanelNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Panel"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-line bg-surface/95 px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] backdrop-blur lg:static lg:flex lg:flex-col lg:gap-1 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none"
    >
      {items.map(({ href, label, short, icon: ItemIcon, tone }) => {
        const active =
          href === "/panel" ? pathname === "/panel" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`group flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-[0.7rem] font-semibold transition-colors lg:min-h-0 lg:flex-row lg:justify-start lg:gap-3 lg:px-2.5 lg:py-2 lg:text-base lg:font-medium ${
              active
                ? "text-ink lg:bg-surface lg:shadow-sm lg:ring-1 lg:ring-line"
                : "text-ink-soft hover:text-ink lg:hover:bg-surface/70"
            }`}
          >
            <span
              className={`grid size-8 place-items-center rounded-lg transition-transform group-hover:scale-110 ${tone} ${
                active ? "" : "max-lg:bg-transparent max-lg:text-ink-soft"
              }`}
            >
              <ItemIcon className="size-[1.1rem]" />
            </span>
            <span className="lg:hidden">{short}</span>
            <span className="hidden lg:inline">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
