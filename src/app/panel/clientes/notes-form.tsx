"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form";
import { saveNotesAction } from "./actions";

const initial: FormState = { status: "idle" };

export function NotesForm({ id, notes }: { id: string; notes: string }) {
  const [state, action] = useActionState(saveNotesAction, initial);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <label htmlFor="notes" className="label">
        Notas internas
      </label>
      <textarea
        id="notes"
        name="notes"
        rows={6}
        maxLength={5000}
        defaultValue={notes}
        className="input"
        placeholder="Preferencias, alergias, lo que hablasteis…"
      />
      <p className="hint">
        Solo las ves tú y tu equipo. No guardes datos de salud si no es
        imprescindible.
      </p>
      <FormMessage status={state.status} message={state.message} />
      <SubmitButton className="btn btn-secondary">Guardar notas</SubmitButton>
    </form>
  );
}
