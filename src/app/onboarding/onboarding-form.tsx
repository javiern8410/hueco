"use client";

import { useActionState, useState } from "react";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { COMMON_TIME_ZONES } from "@/lib/time-zones";
import { createTenantAction, type OnboardingState } from "./actions";

const initial: OnboardingState = { status: "idle" };

const slugify = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

export function OnboardingForm({ appHost }: { appHost: string }) {
  const [state, action] = useActionState(createTenantAction, initial);
  const v = state.values ?? {};
  const [slug, setSlug] = useState(v.slug ?? "");
  const [touched, setTouched] = useState(false);

  return (
    <form action={action} className="space-y-4" noValidate>
      <Field
        label="Nombre del negocio"
        name="name"
        defaultValue={v.name}
        error={state.fields?.name}
        onChange={(event) => {
          if (!touched) setSlug(slugify(event.currentTarget.value));
        }}
        required
      />
      <Field
        label="Dirección de tu página de reservas"
        name="slug"
        value={slug}
        onChange={(event) => {
          setTouched(true);
          setSlug(event.currentTarget.value.toLowerCase());
        }}
        hint={
          <>
            Tus clientes reservarán en{" "}
            <strong>
              {appHost}/{slug || "tu-negocio"}
            </strong>
          </>
        }
        error={state.fields?.slug}
        required
      />
      <Field
        as="select"
        label="Zona horaria"
        name="timeZone"
        defaultValue={v.timeZone ?? "Europe/Madrid"}
        error={state.fields?.timeZone}
      >
        {COMMON_TIME_ZONES.map((zone) => (
          <option key={zone.value} value={zone.value}>
            {zone.label}
          </option>
        ))}
      </Field>
      <SubmitButton className="btn btn-primary w-full" pendingLabel="Creando…">
        Crear mi agenda
      </SubmitButton>
    </form>
  );
}
