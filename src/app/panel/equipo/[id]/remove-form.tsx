"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { type RemoveState, removeResourceAction } from "../actions";

const initial: RemoveState = { status: "idle" };

/** Deletes it if it never had bookings; otherwise deactivates it. */
export function RemoveResourceForm({
  id,
  used,
}: {
  id: string;
  used: boolean;
}) {
  const [state, action] = useActionState(removeResourceAction, initial);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <FormMessage status={state.status} message={state.message} />
      <SubmitButton
        className="btn btn-danger"
        pendingLabel={used ? "Dando de baja…" : "Eliminando…"}
      >
        {used ? "Dar de baja" : "Eliminar"}
      </SubmitButton>
    </form>
  );
}
