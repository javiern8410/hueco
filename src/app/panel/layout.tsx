import Link from "next/link";
import { Suspense } from "react";
import { signOutAction } from "@/app/(auth)/actions";
import { requireMembership } from "@/auth/session";
import { ProductLogo } from "@/components/brand/logo";
import { PanelNav } from "./nav";

async function Account() {
  const { user, membership } = await requireMembership();
  return (
    <div className="space-y-3 border-t border-line pt-4 text-sm">
      <div>
        <p className="font-semibold">{membership.tenant.name}</p>
        <p className="truncate text-ink-soft">{user.email}</p>
      </div>
      <Link
        href={`/${membership.tenant.slug}`}
        className="link block"
        target="_blank"
      >
        Ver mi página de reservas
      </Link>
      <form action={signOutAction}>
        <button type="submit" className="text-ink-soft hover:text-ink">
          Cerrar sesión
        </button>
      </form>
    </div>
  );
}

export default function PanelLayout({ children }: LayoutProps<"/panel">) {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 md:flex-row md:px-6">
      <aside className="flex shrink-0 flex-col gap-6 md:sticky md:top-6 md:h-[calc(100dvh-3rem)] md:w-56">
        <ProductLogo href="/panel" />
        <Suspense fallback={<div className="h-10 md:h-48" />}>
          <PanelNav />
        </Suspense>
        <div className="md:mt-auto">
          <Suspense fallback={null}>
            <Account />
          </Suspense>
        </div>
      </aside>
      <main className="min-w-0 flex-1">
        <Suspense fallback={<p className="text-ink-soft">Cargando…</p>}>
          {children}
        </Suspense>
      </main>
    </div>
  );
}
