"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { type ServicesState, saveServicesAction } from "../actions";

const initial: ServicesState = { status: "idle" };

/** Which services this chair or professional does. */
export function ServicesForm({
  id,
  services,
}: {
  id: string;
  services: { id: string; title: string; checked: boolean; hidden: boolean }[];
}) {
  const [state, action] = useActionState(saveServicesAction, initial);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <FormMessage status={state.status} message={state.message} />
      <fieldset>
        <legend className="sr-only">Servicios que hace</legend>
        <ul className="grid gap-1 sm:grid-cols-2">
          {services.map((s) => (
            <li key={s.id}>
              <label className="flex min-h-11 items-start gap-2 py-2.5">
                <input
                  type="checkbox"
                  name="service"
                  value={s.id}
                  defaultChecked={s.checked}
                  className="mt-0.5 size-5 shrink-0 accent-primary"
                />
                <span>
                  {s.title}
                  {s.hidden ? (
                    <span className="text-ink-soft"> (oculto)</span>
                  ) : null}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <SubmitButton>Guardar servicios</SubmitButton>
    </form>
  );
}
