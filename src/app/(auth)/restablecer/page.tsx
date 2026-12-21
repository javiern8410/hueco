import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NewPasswordForm } from "../password-forms";

export const metadata: Metadata = {
  title: "Contraseña nueva",
  robots: { index: false, follow: false },
  // The address carries the one-use code: do not send it anywhere.
  referrer: "no-referrer",
};

async function Reset({
  searchParams,
}: {
  searchParams: PageProps<"/restablecer">["searchParams"];
}) {
  const { token } = await searchParams;
  return typeof token === "string" ? (
    <NewPasswordForm token={token} />
  ) : (
    <p>
      El enlace ha caducado o ya se ha usado.{" "}
      <Link href="/recuperar" className="link">
        Pide otro
      </Link>
      .
    </p>
  );
}

export default function ResetPage(props: PageProps<"/restablecer">) {
  return (
    <>
      <h1 className="mb-6 text-3xl">Pon una contraseña nueva</h1>
      <Suspense fallback={<p className="text-ink-soft">Cargando…</p>}>
        <Reset searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
