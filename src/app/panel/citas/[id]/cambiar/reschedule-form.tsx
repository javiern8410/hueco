"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { rescheduleAction, type StaffBookingFormState } from "../../actions";
import { type SlotOption, SlotRadios } from "../../slot-radios";

const initial: StaffBookingFormState = { status: "idle" };

export function RescheduleForm({
  id,
  dayLabel,
  slots,
  canEmail,
}: {
  id: string;
  dayLabel: string;
  slots: SlotOption[];
  canEmail: boolean;
}) {
  const [state, action] = useActionState(rescheduleAction, initial);
  const v = state.values ?? {};
  return (
    <form action={action} className="space-y-6" noValidate>
      <input type="hidden" name="id" value={id} />
      <FormMessage status={state.status} message={state.message} />
      <fieldset className="card space-y-4 p-5">
        <legend className="sr-only">Nueva hora</legend>
        <h2 className="text-lg first-letter:uppercase">{dayLabel}</h2>
        <SlotRadios
          slots={slots}
          defaultValue={v.start}
          error={state.fields?.start}
        />
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            name="notify"
            defaultChecked={
              canEmail && (v.notify === undefined || v.notify === "on")
            }
            disabled={!canEmail}
            className="mt-1 size-5 accent-brand-700"
          />
          <span>
            Avisar al cliente por correo del cambio
            <span className="hint block">
              {canEmail
                ? "Le llega la nueva hora, la anterior y el enlace para cancelar."
                : "Este cliente no tiene correo: avísale por teléfono."}
            </span>
          </span>
        </label>
        <p className="hint">
          A tu negocio le llega siempre una copia al correo de avisos (Marca y
          ajustes).
        </p>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingLabel="Cambiando…">
          Cambiar a esta hora
        </SubmitButton>
        <Link href={`/panel/citas/${id}`} className="btn btn-secondary">
          Volver
        </Link>
      </div>
    </form>
  );
}
