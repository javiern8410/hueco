"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  changeRoleAction,
  type InviteState,
  inviteAction,
  removeMemberAction,
  resendInvitationAction,
  type TeamActionState,
} from "./actions";
import { ROLE_HELP } from "./role-help";

const idle = { status: "idle" } as const;

export function InviteForm() {
  const [state, action] = useActionState<InviteState, FormData>(
    inviteAction,
    idle,
  );
  const form = useRef<HTMLFormElement>(null);
  const roleError = `role-error-${useId().replace(/:/g, "")}`;
  // Sent: an empty form for the next one.
  useEffect(() => {
    if (state.status === "ok") form.current?.reset();
  }, [state]);
  const v = state.values ?? {};
  return (
    <form ref={form} action={action} className="space-y-4">
      <FormMessage status={state.status} message={state.message} />
      <Field
        label="Correo electrónico"
        name="email"
        type="email"
        autoComplete="off"
        defaultValue={v.email}
        error={state.fields?.email}
        hint="Con este correo tendrá que entrar o crear su cuenta."
        required
      />
      <fieldset
        aria-describedby={state.fields?.role ? roleError : undefined}
        className="space-y-2"
      >
        <legend className="label">Rol</legend>
        {(["member", "admin"] as const).map((role) => (
          <label
            key={role}
            className="flex cursor-pointer gap-3 rounded-xl border border-line p-3 has-checked:border-primary has-checked:bg-brand-100/50 has-focus-visible:outline-2 has-focus-visible:outline-focus"
          >
            <input
              type="radio"
              name="role"
              value={role}
              defaultChecked={(v.role ?? "member") === role}
              className="mt-1 accent-[var(--color-primary)]"
            />
            <span>
              <span className="block font-semibold">
                {role === "admin" ? "Administrador" : "Miembro"}
              </span>
              <span className="block text-sm text-ink-soft">
                {ROLE_HELP[role]}
              </span>
            </span>
          </label>
        ))}
        {state.fields?.role ? (
          <p id={roleError} className="field-error">
            {state.fields.role}
          </p>
        ) : null}
      </fieldset>
      <p className="hint">
        Verá los datos de tus clientes: invita solo a quien trabaja contigo y
        quítale el acceso cuando deje de hacerlo.
      </p>
      <SubmitButton pendingLabel="Enviando…">Enviar invitación</SubmitButton>
    </form>
  );
}

export function ResendButton({ id }: { id: string }) {
  const [state, action] = useActionState<TeamActionState, FormData>(
    resendInvitationAction,
    idle,
  );
  return (
    <form action={action} className="contents">
      <input type="hidden" name="id" value={id} />
      <SubmitButton
        className="btn btn-secondary btn-sm"
        pendingLabel="Reenviando…"
      >
        Reenviar
      </SubmitButton>
      {state.message ? (
        <span className="basis-full">
          <FormMessage status={state.status} message={state.message} />
        </span>
      ) : null}
    </form>
  );
}

export function RoleForm({
  userId,
  name,
  role,
}: {
  userId: string;
  name: string;
  role: "admin" | "member";
}) {
  const [state, action] = useActionState<TeamActionState, FormData>(
    changeRoleAction,
    idle,
  );
  const id = `role-${useId().replace(/:/g, "")}`;
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <label htmlFor={id} className="sr-only">
        Rol de {name}
      </label>
      <select
        id={id}
        name="role"
        defaultValue={role}
        className="input min-h-10 w-auto py-1.5"
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
      >
        <option value="member">Miembro</option>
        <option value="admin">Administrador</option>
      </select>
      <FormMessage status={state.status} message={state.message} />
    </form>
  );
}

export function RemoveMember({
  userId,
  name,
}: {
  userId: string;
  name: string;
}) {
  return (
    <details className="text-sm">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-danger">
        Quitar acceso
      </summary>
      <form action={removeMemberAction} className="mt-2 space-y-2">
        <input type="hidden" name="userId" value={userId} />
        <p>
          {name} dejará de entrar en el panel al momento. Su cuenta y lo que
          hizo en el panel se quedan.
        </p>
        <SubmitButton
          className="btn btn-danger btn-sm"
          pendingLabel="Quitando…"
        >
          Quitar el acceso a {name}
        </SubmitButton>
      </form>
    </details>
  );
}
