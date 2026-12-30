"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form";
import { rescheduleByAttendeeAction } from "../actions";

const initial: FormState = { status: "idle" };

export function ConfirmChange({
  id,
  token,
  start,
  label,
  otherHref,
}: {
  id: string;
  token: string;
  start: string;
  label: string;
  otherHref: string;
}) {
  const [state, action] = useActionState(rescheduleByAttendeeAction, initial);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="start" value={start} />
      <div className="tenant-tint rounded-2xl p-4">
        <p className="text-sm">Nueva hora</p>
        <p className="font-display text-xl font-bold first-letter:uppercase">
          {label}
        </p>
      </div>
      <FormMessage status={state.status} message={state.message} />
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton
          className="btn btn-primary w-full sm:w-auto"
          pendingLabel="Cambiando…"
        >
          Cambiar a esta hora
        </SubmitButton>
        <Link href={otherHref} className="link text-sm">
          Elegir otra
        </Link>
      </div>
      <p className="hint">Te enviaremos un correo con la hora nueva.</p>
    </form>
  );
}
