import Link from "next/link";
import { Suspense } from "react";
import { signOutAction } from "@/app/(auth)/actions";
import { requireMembership } from "@/auth/session";
import { ProductLogo } from "@/components/brand/logo";
import { LogOutIcon } from "@/components/icons";
import { ThemeToggle } from "@/components/theme-toggle";
import { DismissableDetails } from "@/components/ui/dismissable-details";
import { PanelNav } from "./nav";

function AccountDetails({
  tenantName,
  tenantSlug,
  email,
}: {
  tenantName: string;
  tenantSlug: string;
  email: string;
}) {
  return (
    <div className="space-y-2 text-sm">
      <div>
        <p className="font-semibold">{tenantName}</p>
        <p className="truncate text-ink-soft">{email}</p>
      </div>
      <Link
        href={`/${tenantSlug}`}
        className="link inline-flex min-h-9 items-center"
        target="_blank"
      >
        Ver mi página de reservas
      </Link>
      <form action={signOutAction}>
        <button
          type="submit"
          className="inline-flex min-h-9 items-center gap-2 text-ink-soft hover:text-ink"
        >
          <LogOutIcon className="size-4" />
          Cerrar sesión
        </button>
      </form>
    </div>
  );
}

async function Account() {
  const { user, membership } = await requireMembership();
  const details = (
    <AccountDetails
      tenantName={membership.tenant.name}
      tenantSlug={membership.tenant.slug}
      email={user.email}
    />
  );
  return (
    <>
      {/* Phones and tablets: the account lives behind the initial, top right. */}
      <DismissableDetails className="relative lg:hidden">
        <summary
          aria-label="Tu cuenta"
          className="grid size-11 cursor-pointer list-none place-items-center rounded-full bg-brand-100 font-display text-lg font-bold text-brand-700 [&::-webkit-details-marker]:hidden"
        >
          {membership.tenant.name.charAt(0).toUpperCase()}
        </summary>
        <div className="card absolute right-0 z-50 mt-2 w-64 p-4 shadow-[0_12px_30px_-12px_rgb(23_34_79/0.35)]">
          {details}
        </div>
      </DismissableDetails>
      <div className="hidden border-t border-line pt-4 lg:block">{details}</div>
    </>
  );
}

export default function PanelLayout({ children }: LayoutProps<"/panel">) {
  return (
    // pb-28 on phones leaves room for the bottom tab bar (PanelNav).
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 pt-4 pb-28 lg:flex-row lg:px-6 lg:py-6">
      <aside className="flex shrink-0 items-center justify-between gap-6 lg:sticky lg:top-6 lg:h-[calc(100dvh-3rem)] lg:w-56 lg:flex-col lg:items-stretch lg:justify-start">
        <ProductLogo href="/panel" />
        <Suspense fallback={null}>
          <PanelNav />
        </Suspense>
        <div className="flex items-center gap-2 lg:mt-auto lg:flex-col lg:items-stretch lg:gap-3">
          <div className="lg:hidden">
            <ThemeToggle />
          </div>
          <div className="hidden lg:block">
            <ThemeToggle withLabel />
          </div>
          <Suspense fallback={<div className="size-11" />}>
            <Account />
          </Suspense>
        </div>
      </aside>
      {/* loading.tsx wraps each page in its own boundary below this layout. */}
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
