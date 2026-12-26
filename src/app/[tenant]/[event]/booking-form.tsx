"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { NO_SENSITIVE_DATA } from "@/lib/privacy-text";
import { type BookingFormState, bookAction } from "./actions";

const initial: BookingFormState = { status: "idle" };

export function BookingForm(props: {
  tenant: string;
  tenantName: string;
  /** The exact words kept as proof if they tick the box. */
  consentText: string;
  event: string;
  start: string;
  timeZone: string;
  /** Who the client picked, if anyone. */
  resourceId?: string;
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
      {props.resourceId ? (
        <input type="hidden" name="resourceId" value={props.resourceId} />
      ) : null}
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
        hint={NO_SENSITIVE_DATA}
      />
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          name="marketingConsent"
          defaultChecked={v.marketingConsent === "on"}
          className="mt-0.5 size-5 shrink-0"
        />
        <span>
          (Opcional) {props.consentText} Te enviaremos un correo para
          confirmarlo.
        </span>
      </label>
      <p className="hint">
        {props.tenantName} usará tus datos para gestionar tu cita. Puedes
        acceder a ellos, corregirlos, borrarlos y ejercer otros derechos.{" "}
        <Link
          href={`/${props.tenant}/privacidad`}
          className="link"
          target="_blank"
        >
          Más información
        </Link>
        .
      </p>
      <SubmitButton
        className="btn btn-primary w-full"
        pendingLabel="Reservando…"
      >
        Confirmar cita
      </SubmitButton>
      <p className="hint text-center">
        No se paga ahora. Puedes cancelar sin coste.
      </p>
    </form>
  );
}
