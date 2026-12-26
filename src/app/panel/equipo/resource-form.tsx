"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ResourceState } from "./actions";

const initial: ResourceState = { status: "idle" };

/** Name and kind of a chair or professional: to add one or to edit it. */
export function ResourceForm({
  action: save,
  resource,
  nameMax,
  submitLabel,
}: {
  action: (state: ResourceState, formData: FormData) => Promise<ResourceState>;
  resource?: { id: string; name: string; kind: string };
  nameMax: number;
  submitLabel: string;
}) {
  const [state, action] = useActionState(save, initial);
  const v = state.values ?? {};
  const errors = state.fields ?? {};
  const kind = v.kind ?? resource?.kind ?? "person";
  // Adding: a fresh form after each save. Editing: keep what was saved.
  const formKey = !resource && state.status === "ok" ? state.message : "form";

  return (
    <form key={formKey} action={action} className="space-y-4" noValidate>
      {resource ? <input type="hidden" name="id" value={resource.id} /> : null}
      <FormMessage status={state.status} message={state.message} />
      <Field
        label="Nombre"
        name="name"
        defaultValue={v.name ?? resource?.name ?? ""}
        maxLength={nameMax}
        error={errors.name}
        hint="El que verán tus clientes si les dejas elegir: «Lucía», «Sillón 2». Basta con el nombre de pila o un alias, sin apellidos. Si es una persona, avísale de que su nombre sale en tu página de reservas."
        required
      />
      <fieldset className="space-y-1">
        <legend className="label">Es</legend>
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="radio"
            name="kind"
            value="person"
            className="size-5 accent-primary"
            defaultChecked={kind === "person"}
          />
          Una persona del equipo
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="radio"
            name="kind"
            value="station"
            className="size-5 accent-primary"
            defaultChecked={kind === "station"}
          />
          Un sillón, una camilla o una mesa
        </label>
        {errors.kind ? <p className="field-error">{errors.kind}</p> : null}
      </fieldset>
      <SubmitButton>{submitLabel}</SubmitButton>
    </form>
  );
}
