import type { ReactNode } from "react";
import { ProductLogo } from "@/components/brand/logo";
import { BookingScene } from "@/components/landing/booking-scene";
import { ThemeToggle } from "@/components/theme-toggle";

/** Sign-in, sign-up and onboarding: form on the left, the animated agenda on the right. */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid flex-1 lg:grid-cols-2">
      <main className="flex flex-col px-6 py-8">
        <div className="flex items-center justify-between">
          <ProductLogo />
          <ThemeToggle />
        </div>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-md">{children}</div>
        </div>
      </main>
      <aside
        aria-hidden="true"
        className="relative hidden flex-col justify-center gap-12 overflow-hidden bg-brand-900 p-12 text-white lg:flex"
      >
        <div className="absolute -top-24 -right-24 size-80 rounded-full bg-grape-500/30 blur-3xl" />
        <div className="absolute -bottom-24 -left-16 size-80 rounded-full bg-peach-400/25 blur-3xl" />
        <div className="relative">
          <p className="font-display text-4xl font-bold leading-tight">
            Mientras atiendes,{" "}
            <span className="text-peach-300">tu agenda trabaja.</span>
          </p>
          <p className="mt-3 max-w-md text-brand-200">
            Tus clientes eligen hueco, reciben su confirmación y tú solo ves las
            citas llegar.
          </p>
        </div>
        <div className="relative">
          <BookingScene compact />
        </div>
      </aside>
    </div>
  );
}
