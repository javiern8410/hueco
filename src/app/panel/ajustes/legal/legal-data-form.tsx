"use client";

import { useActionState } from "react";
import { LegalFields } from "@/components/legal-fields";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { type BrandingState, saveLegalAction } from "../actions";

const initial: BrandingState = { status: "idle" };

export function LegalDataForm({
  defaults,
}: {
  defaults: Record<string, string>;
}) {
  const [state, action] = useActionState(saveLegalAction, initial);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage status={state.status} message={state.message} />
      <LegalFields
        values={state.values ?? defaults}
        errors={state.fields ?? {}}
      />
      <SubmitButton>Guardar</SubmitButton>
    </form>
  );
}
