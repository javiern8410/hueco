"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { acceptInvitationAction } from "./actions";

export function AcceptButton({
  id,
  tenantName,
}: {
  id: string;
  tenantName: string;
}) {
  const [state, action] = useActionState(acceptInvitationAction, {
    status: "idle",
  });
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <FormMessage status={state.status} message={state.message} />
      <SubmitButton className="btn btn-primary w-full" pendingLabel="Entrando…">
        Unirme a {tenantName}
      </SubmitButton>
    </form>
  );
}
