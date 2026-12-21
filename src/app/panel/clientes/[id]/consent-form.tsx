"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form";
import { consentAction } from "../actions";

const initial: FormState = { status: "idle" };

export function ConsentForm({ id, given }: { id: string; given: boolean }) {
  const [state, action] = useActionState(consentAction, initial);
  return (
    <form action={action} className="mt-3 space-y-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="do" value={given ? "withdraw" : "request"} />
      <FormMessage status={state.status} message={state.message} />
      <SubmitButton className="btn btn-secondary btn-sm">
        {given ? "Registrar que se da de baja" : "Pedirle que lo confirme"}
      </SubmitButton>
    </form>
  );
}
