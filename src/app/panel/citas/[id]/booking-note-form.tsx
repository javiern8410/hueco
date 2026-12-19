"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form";
import { saveBookingNoteAction } from "../actions";

const initial: FormState = { status: "idle" };

export function BookingNoteForm({ id, note }: { id: string; note: string }) {
  const [state, action] = useActionState(saveBookingNoteAction, initial);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Field
        as="textarea"
        label="Nota interna"
        name="internalNote"
        rows={5}
        maxLength={2000}
        defaultValue={note}
        placeholder="Qué se hizo, qué queda pendiente para la próxima…"
        hint="Solo la ve tu equipo. Aparece en el historial de la ficha. No guardes datos de salud si no es imprescindible."
      />
      <FormMessage status={state.status} message={state.message} />
      <SubmitButton className="btn btn-secondary">Guardar nota</SubmitButton>
    </form>
  );
}
