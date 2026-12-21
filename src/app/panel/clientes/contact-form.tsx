"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { type ContactFormState, saveContactAction } from "./actions";

export interface ContactFormValues {
  id?: string;
  name: string;
  email: string;
  phone: string;
  tags: string;
}

const initial: ContactFormState = { status: "idle" };

/** New client (with notes) or edit an existing one (notes live on the card). */
export function ContactForm({
  defaults,
  knownTags,
  cancelHref,
}: {
  defaults: ContactFormValues;
  knownTags: string[];
  cancelHref: string;
}) {
  const [state, action] = useActionState(saveContactAction, initial);
  const v = { ...defaults, ...(state.values ?? {}) } as Record<string, string>;
  const errors = state.fields ?? {};
  const isNew = !defaults.id;

  return (
    <form action={action} className="space-y-6" noValidate>
      {defaults.id ? (
        <input type="hidden" name="id" value={defaults.id} />
      ) : null}
      <FormMessage status={state.status} message={state.message} />
      {state.existingId ? (
        <p className="text-sm">
          <Link href={`/panel/clientes/${state.existingId}`} className="link">
            Abrir la ficha que ya tiene ese correo
          </Link>
        </p>
      ) : null}

      <fieldset className="card grid gap-4 p-5 md:grid-cols-2">
        <legend className="sr-only">Datos del cliente</legend>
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
          hint="Correo o teléfono: con uno basta."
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
        <Field
          className="md:col-span-2"
          label="Etiquetas"
          name="tags"
          defaultValue={v.tags}
          error={errors.tags}
          autoComplete="off"
          hint={
            knownTags.length > 0 ? (
              <>Separadas por comas. Ya usas: {knownTags.join(", ")}.</>
            ) : (
              <>Separadas por comas, por ejemplo: Bono 10, Prefiere tardes.</>
            )
          }
        />
        {isNew ? (
          <Field
            as="textarea"
            className="md:col-span-2"
            label="Notas internas (opcional)"
            name="notes"
            defaultValue={v.notes}
            maxLength={5000}
            hint="Solo las ves tú y tu equipo. No escribas datos de salud ni otra información delicada."
          />
        ) : null}
      </fieldset>

      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingLabel="Guardando…">
          {isNew ? "Crear cliente" : "Guardar cambios"}
        </SubmitButton>
        <Link href={cancelHref} className="btn btn-secondary">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
