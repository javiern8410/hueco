"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form";
import { answerConsentAction } from "./actions";

const initial: FormState = { status: "idle" };

export function AnswerForm({
  token,
  answer,
}: {
  token: string;
  answer: "yes" | "no";
}) {
  const [state, action] = useActionState(answerConsentAction, initial);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="answer" value={answer} />
      <FormMessage status={state.status} message={state.message} />
      <SubmitButton
        className={answer === "yes" ? "btn btn-primary" : "btn btn-secondary"}
      >
        {answer === "yes" ? "Sí, quiero recibirlos" : "Darme de baja"}
      </SubmitButton>
    </form>
  );
}
