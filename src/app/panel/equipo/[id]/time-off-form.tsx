"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { addTimeOffAction, type TimeOffState } from "../actions";

const initial: TimeOffState = { status: "idle" };

/** Whole days a chair or professional does not work. */
export function TimeOffForm({
  id,
  today,
  noteMax,
}: {
  id: string;
  today: string;
  noteMax: number;
}) {
  const [state, action] = useActionState(addTimeOffAction, initial);
  const v = state.values ?? {};
  const errors = state.fields ?? {};
  const formKey = state.status === "ok" ? state.message : "form";

  return (
    <form key={formKey} action={action} className="space-y-4" noValidate>
      <input type="hidden" name="id" value={id} />
      <FormMessage status={state.status} message={state.message} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Desde"
          name="startsOn"
          type="date"
          min={today}
          defaultValue={v.startsOn ?? ""}
          error={errors.startsOn}
          required
        />
        <Field
          label="Hasta (incluido)"
          name="endsOn"
          type="date"
          min={today}
          defaultValue={v.endsOn ?? ""}
          hint="Déjalo vacío si es un solo día."
        />
      </div>
      <Field
        label="Nota (opcional)"
        name="note"
        maxLength={noteMax}
        defaultValue={v.note ?? ""}
        hint="Solo la ve tu equipo: «Vacaciones», «Formación». Sin datos de salud."
      />
      <SubmitButton>Añadir días libres</SubmitButton>
    </form>
  );
}
