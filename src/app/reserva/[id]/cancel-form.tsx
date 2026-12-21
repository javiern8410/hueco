"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form";
import { NO_SENSITIVE_DATA } from "@/lib/privacy-text";
import { cancelByAttendeeAction } from "./actions";

const initial: FormState = { status: "idle" };

export function CancelForm({ id, token }: { id: string; token: string }) {
  const [state, action] = useActionState(cancelByAttendeeAction, initial);
  if (state.status === "ok")
    return <FormMessage status="ok" message={state.message} />;
  return (
    <details className="text-sm">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-danger">
        No puedo ir: cancelar la cita
      </summary>
      <form action={action} className="mt-3 space-y-3">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="token" value={token} />
        <label htmlFor="reason" className="label">
          Motivo (opcional)
        </label>
        <input id="reason" name="reason" maxLength={500} className="input" />
        <p className="hint">{NO_SENSITIVE_DATA}</p>
        <FormMessage status={state.status} message={state.message} />
        <SubmitButton className="btn btn-danger" pendingLabel="Cancelando…">
          Cancelar la cita
        </SubmitButton>
      </form>
    </details>
  );
}
