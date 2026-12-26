"use client";

import { useActionState, useId } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form";
import { changeResourceAction } from "../actions";

const initial: FormState = { status: "idle" };

/** Moves the booking to another chair or professional free at its time. */
export function ChangeResourceForm({
  id: bookingId,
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
  const id = `change-resource-${useId().replace(/:/g, "")}`;
  const hint = `${requested ? "El cliente lo eligió al reservar. " : ""}Misma hora. ${
    tellsClient
      ? "Le avisamos por correo de quién le atiende ahora."
      : "Al cliente no le llega ningún correo."
  }`;
  return (
    <form action={action} className="space-y-3 border-t border-line pt-4">
      <input type="hidden" name="id" value={bookingId} />
      {options.length === 0 ? (
        <p className="text-sm text-ink-soft">
          No hay otro puesto libre a esa hora que haga este servicio.
        </p>
      ) : (
        <div>
          <label htmlFor={id} className="label">
            Cambiar de puesto
          </label>
          {/* Select and button share one row and one height; the hint goes
              under both, so nothing pushes the button out of line. */}
          <div className="flex flex-col gap-2 sm:flex-row">
            <select
              id={id}
              name="resourceId"
              aria-describedby={`${id}-hint`}
              className="input sm:flex-1"
            >
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
            <SubmitButton
              className="btn btn-secondary"
              pendingLabel="Cambiando…"
            >
              Cambiar
            </SubmitButton>
          </div>
          <p id={`${id}-hint`} className="hint mt-1">
            {hint}
          </p>
        </div>
      )}
      <FormMessage status={state.status} message={state.message} />
    </form>
  );
}
