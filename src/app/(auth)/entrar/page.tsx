import type { Metadata } from "next";
import { Suspense } from "react";
import { googleEnabled } from "@/auth/server";
import { FormMessage } from "@/components/ui/form-message";
import { AuthForm } from "../auth-form";
import { GoogleButton, OrDivider } from "../google-button";

export const metadata: Metadata = { title: "Entrar" };

async function SignIn({
  searchParams,
}: {
  searchParams: PageProps<"/entrar">["searchParams"];
}) {
  const { next, error } = await searchParams;
  const target = typeof next === "string" ? next : undefined;
  return (
    <>
      {error === "google" ? (
        <div className="mb-4">
          <FormMessage
            status="error"
            message="No hemos podido entrar con Google. Inténtalo de nuevo o usa tu correo."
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
