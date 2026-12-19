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

/** Sidebar from md up; on phones, a tab bar fixed to the bottom of the screen. */
export function PanelNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Panel"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-white/95 px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] backdrop-blur md:static md:flex md:flex-col md:gap-1 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none"
    >
      {items.map(({ href, label, short, icon: ItemIcon, tone }) => {
        const active =
          href === "/panel" ? pathname === "/panel" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`group flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-[0.7rem] font-semibold transition-colors md:min-h-0 md:flex-row md:justify-start md:gap-3 md:px-2.5 md:py-2 md:text-base md:font-medium ${
              active
                ? "text-ink md:bg-white md:shadow-sm md:ring-1 md:ring-line"
                : "text-ink-soft hover:text-ink md:hover:bg-white/70"
            }`}
          >
            <span
              className={`grid size-8 place-items-center rounded-lg transition-transform group-hover:scale-110 ${tone} ${
                active ? "" : "max-md:bg-transparent max-md:text-ink-soft"
              }`}
            >
              <ItemIcon className="size-[1.1rem]" />
            </span>
            <span className="md:hidden">{short}</span>
            <span className="hidden md:inline">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
