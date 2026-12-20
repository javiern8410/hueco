"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { type EraseFormState, eraseContactAction } from "../actions";

const initial: EraseFormState = { status: "idle" };

/** Right to erasure: the client's name typed back, so it is never a slip. */
export function EraseForm({ id, name }: { id: string; name: string }) {
  const [state, action] = useActionState(eraseContactAction, initial);
  return (
    <form action={action} className="mt-3 space-y-3">
      <input type="hidden" name="id" value={id} />
      <Field
        label={`Escribe «${name}» para confirmar`}
        name="confirmName"
        autoComplete="off"
        defaultValue={state.values?.confirmName}
        error={state.fields?.confirmName}
        required
      />
      <FormMessage status={state.status} message={state.message} />
      <SubmitButton
        className="btn btn-danger btn-sm"
        pendingLabel="Eliminando…"
      >
        Eliminar para siempre
      </SubmitButton>
    </form>
  );
}
