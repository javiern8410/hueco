"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form";
import { changeResourceAction } from "../actions";

const initial: FormState = { status: "idle" };

/** Moves the booking to another chair or professional free at its time. */
export function ChangeResourceForm({
  id,
  options,
  tellsClient,
  requested,
}: {
  id: string;
  options: { id: string; name: string }[];
  /** The client is emailed about the change. */
  tellsClient: boolean;
  /** The client picked this one when booking. */
  requested: boolean;
}) {
  const [state, action] = useActionState(changeResourceAction, initial);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <FormMessage status={state.status} message={state.message} />
      {options.length === 0 ? (
        <p className="text-sm text-ink-soft">
          No hay otro puesto libre a esa hora que haga este servicio.
        </p>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <Field
            as="select"
            label="Cambiar de puesto"
            name="resourceId"
            className="min-w-48 flex-1"
            hint={`${requested ? "El cliente lo eligió al reservar. " : ""}Misma hora. ${tellsClient ? "Le avisamos por correo de quién le atiende ahora." : "Al cliente no le llega ningún correo."}`}
          >
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </Field>
          <SubmitButton className="btn btn-secondary" pendingLabel="Cambiando…">
            Cambiar
          </SubmitButton>
        </div>
      )}
    </form>
  );
}
