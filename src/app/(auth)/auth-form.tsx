"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { type AuthState, signInAction, signUpAction } from "./actions";

const initial: AuthState = { status: "idle" };

export function AuthForm({
  mode,
  next,
}: {
  mode: "sign-in" | "sign-up";
  next?: string;
}) {
  const [state, action] = useActionState(
    mode === "sign-up" ? signUpAction : signInAction,
    initial,
  );
  const v = state.values ?? {};
  return (
    <form action={action} className="space-y-4" noValidate>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <FormMessage status={state.status} message={state.message} />
      {mode === "sign-up" ? (
        <Field
          label="Tu nombre"
          name="name"
          autoComplete="name"
          defaultValue={v.name}
          error={state.fields?.name}
          required
        />
      ) : null}
      <Field
        label="Correo electrónico"
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={v.email}
        error={state.fields?.email}
        required
      />
      <Field
        label="Contraseña"
        name="password"
        type="password"
        autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
        hint={mode === "sign-up" ? "Mínimo 10 caracteres." : undefined}
        error={state.fields?.password}
        required
      />
      <SubmitButton
        className="btn btn-primary w-full"
        pendingLabel="Un momento…"
      >
        {mode === "sign-up" ? "Crear cuenta" : "Entrar"}
      </SubmitButton>
      <p className="text-center text-sm text-ink-soft">
        {mode === "sign-up" ? (
          <>
            ¿Ya tienes cuenta?{" "}
            <Link href="/entrar" className="link">
              Entra
            </Link>
          </>
        ) : (
          <>
            ¿Aún no tienes cuenta?{" "}
            <Link href="/registro" className="link">
              Créala gratis
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
