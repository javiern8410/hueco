import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { googleEnabled } from "@/auth/server";
import { currentUser } from "@/auth/session";
import { FormMessage } from "@/components/ui/form-message";
import { safeNext } from "@/lib/form";
import { AuthForm } from "../auth-form";
import { GoogleButton, OrDivider } from "../google-button";

export const metadata: Metadata = { title: "Entrar" };

async function SignIn({
  searchParams,
}: {
  searchParams: PageProps<"/entrar">["searchParams"];
}) {
  const { next, error, revisa, verificado, cambiada } = await searchParams;
  const target = typeof next === "string" ? next : undefined;
  if (await currentUser()) redirect(safeNext(target, "/panel"));
  const notice = revisa
    ? "Te hemos enviado un correo. Ábrelo y confirma tu dirección para entrar."
    : cambiada
      ? "Contraseña cambiada. Entra con la nueva."
      : verificado && !error
        ? "Correo confirmado. Ya puedes entrar."
        : null;
  return (
    <>
      {notice ? (
        <div className="mb-4">
          <FormMessage status="ok" message={notice} />
        </div>
      ) : null}
      {verificado && error ? (
        <div className="mb-4">
          <FormMessage
            status="error"
            message="El enlace ha caducado. Entra con tu contraseña y te enviamos otro."
          />
        </div>
      ) : null}
      {error && !verificado ? (
        <div className="mb-4">
          <FormMessage
            status="error"
            message={
              error === "account_not_linked"
                ? "Ya tienes una cuenta con ese correo y contraseña. Entra con ella; si no la recuerdas, usa «He olvidado la contraseña»."
                : "No hemos podido entrar con Google. Inténtalo de nuevo o usa tu correo."
            }
          />
        </div>
      ) : null}
      {googleEnabled() ? (
        <>
          <GoogleButton next={target} />
          <OrDivider />
        </>
      ) : null}
      <AuthForm mode="sign-in" next={target} />
    </>
  );
}

export default function SignInPage(props: PageProps<"/entrar">) {
  return (
    <>
      <h1 className="mb-6 text-3xl">Entra en tu agenda</h1>
      <Suspense fallback={<AuthForm mode="sign-in" />}>
        <SignIn searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
