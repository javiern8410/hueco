"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { type BookingFormState, bookAction } from "./actions";

const initial: BookingFormState = { status: "idle" };

export function BookingForm(props: {
  tenant: string;
  tenantName: string;
  event: string;
  start: string;
  timeZone: string;
}) {
  const [state, action] = useActionState(bookAction, initial);
  const v = state.values ?? {};
  const errors = state.fields ?? {};
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="tenant" value={props.tenant} />
      <input type="hidden" name="event" value={props.event} />
      <input type="hidden" name="start" value={props.start} />
      <input type="hidden" name="timeZone" value={props.timeZone} />
      <div aria-hidden="true" className="hidden">
        <label>
          No rellenes este campo
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <FormMessage status={state.status} message={state.message} />
      <Field
        label="Nombre y apellidos"
        name="name"
        autoComplete="name"
        defaultValue={v.name}
        error={errors.name}
        required
      />
      <Field
        label="Correo electrónico"
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={v.email}
        error={errors.email}
        hint="Te enviamos aquí la confirmación."
        required
      />
      <Field
        label="Teléfono (opcional)"
        name="phone"
        type="tel"
        autoComplete="tel"
        defaultValue={v.phone}
        error={errors.phone}
      />
      <Field
        as="textarea"
        label="¿Algo que debamos saber? (opcional)"
        name="notes"
        defaultValue={v.notes}
        error={errors.notes}
      />
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          name="marketingConsent"
          defaultChecked={v.marketingConsent === "on"}
          className="mt-0.5 size-5 shrink-0"
        />
        <span>
          Quiero recibir novedades y ofertas de {props.tenantName} por correo.
          Es opcional y puedo darme de baja cuando quiera.
        </span>
      </label>
      <p className="hint">
        {props.tenantName} usará estos datos para gestionar tu cita y avisarte
        de cambios y, solo si marcas la casilla, para enviarte novedades.
      </p>
      <SubmitButton
        className="btn btn-primary w-full"
        pendingLabel="Reservando…"
      >
        Confirmar cita
      </SubmitButton>
    </form>
  );
}
