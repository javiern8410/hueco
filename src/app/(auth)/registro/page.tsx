import type { Metadata } from "next";
import { googleEnabled } from "@/auth/server";
import { AuthForm } from "../auth-form";
import { GoogleButton, OrDivider } from "../google-button";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function SignUpPage() {
  return (
    <>
      <h1 className="mb-1 text-3xl">Crea tu cuenta</h1>
      <p className="mb-6 text-ink-soft">
        En el siguiente paso das de alta tu negocio.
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
