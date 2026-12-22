"use client";

import { useActionState, useState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { addClosedDayAction, type ClosedDayState } from "./actions";

const initial: ClosedDayState = { status: "idle" };

/** Holidays, time off or a day with other hours. */
export function ClosedDayForm({
  today,
  noteMax,
}: {
  today: string;
  noteMax: number;
}) {
  const [state, action] = useActionState(addClosedDayAction, initial);
  const v = state.values ?? {};
  const [mode, setMode] = useState(v.mode === "open" ? "open" : "closed");
  const errors = state.fields ?? {};
  // A fresh form after each save; the values stay after an error.
  const formKey = state.status === "ok" ? state.message : "form";

  return (
    <form key={formKey} action={action} className="space-y-4" noValidate>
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
      <fieldset className="space-y-2">
        <legend className="label">Esos días</legend>
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="radio"
            name="mode"
            value="closed"
            className="size-5"
            checked={mode === "closed"}
            onChange={() => setMode("closed")}
          />
          Cerrado todo el día
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="radio"
            name="mode"
            value="open"
            className="size-5"
            checked={mode === "open"}
            onChange={() => setMode("open")}
          />
          Abierto con otro horario
        </label>
      </fieldset>
      {mode === "open" ? (
        <fieldset className="space-y-3">
          <legend className="label">Horario de esos días</legend>
          {errors.ranges ? (
            <p className="text-sm text-danger">{errors.ranges}</p>
          ) : null}
          {[1, 2].map((n) => (
            <div key={n} className="grid grid-cols-2 gap-3 sm:max-w-sm">
              <Field
                label={n === 1 ? "Abre" : "Abre por la tarde"}
                name={`start${n}`}
                type="time"
                defaultValue={v[`start${n}`] ?? (n === 1 ? "09:00" : "")}
              />
              <Field
                label={n === 1 ? "Cierra" : "Cierra por la tarde"}
                name={`end${n}`}
                type="time"
                defaultValue={v[`end${n}`] ?? (n === 1 ? "14:00" : "")}
              />
            </div>
          ))}
          <p className="hint">El segundo tramo es opcional.</p>
        </fieldset>
      ) : null}
      <Field
        label="Motivo (opcional)"
        name="note"
        maxLength={noteMax}
        defaultValue={v.note ?? ""}
        placeholder="Vacaciones, festivo local…"
        hint="Solo lo ve tu equipo."
      />
      <SubmitButton className="btn btn-primary" pendingLabel="Guardando…">
        Guardar
      </SubmitButton>
    </form>
  );
}
