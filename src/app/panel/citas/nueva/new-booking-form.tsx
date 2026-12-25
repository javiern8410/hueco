"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { createBookingAction, type StaffBookingFormState } from "../actions";
import { type SlotOption, SlotRadios } from "../slot-radios";

export interface ContactOption {
  id: string;
  name: string;
  /** Email or phone, to tell namesakes apart. */
  detail: string;
  hasEmail: boolean;
}

const initial: StaffBookingFormState = { status: "idle" };

/** Step 2: the time, who it is for, a note and whether to email them. */
export function NewBookingForm({
  eventTypeId,
  resourceId = "",
  dayLabel,
  slots,
  fixedContact,
  contacts,
  changeContactHref,
}: {
  eventTypeId: string;
  /** A chosen chair or professional; empty: whichever is free. */
  resourceId?: string;
  dayLabel: string;
  slots: SlotOption[];
  /** Coming from a client's card: the booking is for them. */
  fixedContact: ContactOption | null;
  contacts: ContactOption[];
  changeContactHref: string;
}) {
  const [state, action] = useActionState(createBookingAction, initial);
  const v = state.values ?? {};
  const errors = state.fields ?? {};
  const [contactId, setContactId] = useState(
    fixedContact?.id ?? v.contactId ?? "",
  );
  const chosen =
    fixedContact ?? contacts.find((c) => c.id === contactId) ?? null;
  const canEmail = chosen ? chosen.hasEmail : true;

  return (
    <form action={action} className="space-y-6" noValidate>
      <input type="hidden" name="eventTypeId" value={eventTypeId} />
      <input type="hidden" name="resourceId" value={resourceId} />
      <FormMessage status={state.status} message={state.message} />

      <fieldset className="card space-y-3 p-5">
        <legend className="sr-only">Hora</legend>
        <h2 className="text-lg first-letter:uppercase">{dayLabel}</h2>
        <SlotRadios
          slots={slots}
          defaultValue={v.start}
          error={errors.start ?? errors.eventTypeId}
        />
      </fieldset>

      <fieldset className="card grid gap-4 p-5 md:grid-cols-2">
        <legend className="sr-only">Cliente</legend>
        <h2 className="text-lg md:col-span-2">Cliente</h2>
        {fixedContact ? (
          <div className="flex flex-wrap items-center justify-between gap-2 md:col-span-2">
            <input type="hidden" name="contactId" value={fixedContact.id} />
            <p>
              <strong>{fixedContact.name}</strong>{" "}
              <span className="text-ink-soft">{fixedContact.detail}</span>
            </p>
            <Link
              href={changeContactHref}
              className="link inline-flex min-h-9 items-center text-sm"
            >
              Elegir otro cliente
            </Link>
          </div>
        ) : (
          <>
            <Field
              as="select"
              className="md:col-span-2"
              label="¿Para quién?"
              name="contactId"
              value={contactId}
              onChange={(event) => setContactId(event.target.value)}
              error={errors.contactId}
            >
              <option value="">Cliente nuevo</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.detail ? ` · ${c.detail}` : ""}
                </option>
              ))}
            </Field>
            {contactId === "" ? (
              <>
                <Field
                  className="md:col-span-2"
                  label="Nombre y apellidos"
                  name="name"
                  defaultValue={v.name}
                  error={errors.name}
                  autoComplete="off"
                  required
                />
                <Field
                  label="Correo electrónico"
                  name="email"
                  type="email"
                  inputMode="email"
                  defaultValue={v.email}
                  error={errors.email}
                  hint="Correo o teléfono: con uno basta. Se crea su ficha."
                  autoComplete="off"
                />
                <Field
                  label="Teléfono"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  defaultValue={v.phone}
                  error={errors.phone}
                  autoComplete="off"
                />
              </>
            ) : null}
          </>
        )}
      </fieldset>

      <fieldset className="card space-y-4 p-5">
        <legend className="sr-only">Nota y aviso</legend>
        <Field
          as="textarea"
          label="Nota interna (opcional)"
          name="internalNote"
          defaultValue={v.internalNote}
          maxLength={2000}
          hint="Solo la ve tu equipo. No escribas datos de salud ni otra información delicada."
        />
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            name="notify"
            defaultChecked={
              canEmail && (v.notify === undefined || v.notify === "on")
            }
            disabled={!canEmail}
            className="mt-1 size-5 accent-primary"
          />
          <span>
            Enviar la confirmación al cliente por correo
            <span className="hint block">
              {canEmail
                ? "Con el enlace para cancelar si no puede venir."
                : "Este cliente no tiene correo en su ficha."}
            </span>
          </span>
        </label>
        <p className="hint">
          Si no le envías el correo, dile de palabra que guardas sus datos para
          gestionar la cita y que tu página de reservas explica cómo.
        </p>
        <p className="hint">
          A tu negocio le llega siempre una copia al correo de avisos (Marca y
          ajustes).
        </p>
      </fieldset>

      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingLabel="Creando…">Crear cita</SubmitButton>
        <Link href="/panel" className="btn btn-secondary">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
