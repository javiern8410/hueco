import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { googleEnabled } from "@/auth/server";
import { currentUser } from "@/auth/session";
import { signUpOpen } from "@/lib/env";
import { AuthForm } from "../auth-form";
import { GoogleButton, OrDivider } from "../google-button";

export const metadata: Metadata = { title: "Crear cuenta" };

async function SignUp() {
  await connection();
  if (await currentUser()) redirect("/panel");
  if (!signUpOpen())
    return (
      <p>
        Todavía no se pueden crear cuentas. Si ya tienes una,{" "}
        <Link href="/entrar" className="link">
          entra
        </Link>
        .
      </p>
    );
  return (
    <>
      <p className="mb-6 text-ink-soft">
        En el siguiente paso das de alta tu negocio o, si te han invitado,
        entras en el suyo.
      </p>
      {googleEnabled() ? (
        <>
          <GoogleButton />
          <OrDivider />
        </>
      ) : null}
      <AuthForm mode="sign-up" />
    </>
  );
}

export default function SignUpPage() {
  return (
    <>
      <h1 className="mb-1 text-3xl">Crea tu cuenta</h1>
      <Suspense fallback={<p className="text-ink-soft">Cargando…</p>}>
        <SignUp />
      </Suspense>
    </>
  );
}
