"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  type AuthState,
  requestResetAction,
  resetPasswordAction,
} from "./actions";

const initial: AuthState = { status: "idle" };

export function RequestResetForm() {
  const [state, action] = useActionState(requestResetAction, initial);
  if (state.status === "ok")
    return <FormMessage status="ok" message={state.message} />;
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage status={state.status} message={state.message} />
      <Field
        label="Correo electrónico"
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={state.values?.email}
        error={state.fields?.email}
        required
      />
      <SubmitButton className="btn btn-primary w-full" pendingLabel="Enviando…">
        Enviarme el enlace
      </SubmitButton>
      <p className="text-center text-sm">
        <Link href="/entrar" className="link">
          Volver a entrar
        </Link>
      </p>
    </form>
  );
}

export function NewPasswordForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPasswordAction, initial);
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="token" value={token} />
      <FormMessage status={state.status} message={state.message} />
      <Field
        label="Contraseña nueva"
        name="password"
        type="password"
        autoComplete="new-password"
        hint="Mínimo 10 caracteres. Se cerrarán las sesiones abiertas."
        error={state.fields?.password}
        required
      />
      <SubmitButton className="btn btn-primary w-full">
        Cambiar la contraseña
      </SubmitButton>
    </form>
  );
}
