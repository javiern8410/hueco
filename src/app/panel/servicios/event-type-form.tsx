"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { type EventTypeFormState, saveEventTypeAction } from "./actions";

export interface EventTypeFormValues {
  id?: string;
  title: string;
  slug: string;
  description: string;
  price: string;
  durationMinutes: string;
  locationType: string;
  locationValue: string;
  bufferBeforeMinutes: string;
  bufferAfterMinutes: string;
  minNoticeHours: string;
  maxDaysAhead: string;
  slotIntervalMinutes: string;
  active: boolean;
}

const locationLabels: Record<
  string,
  { label: string; value: string; placeholder: string }
> = {
  in_person: {
    label: "En persona",
    value: "Dirección",
    placeholder: "Calle Mayor 1, Valencia",
  },
  phone: {
    label: "Por teléfono",
    value: "Teléfono al que llamas o te llaman (opcional)",
    placeholder: "",
  },
  video: {
    label: "Videollamada",
    value: "Enlace de la videollamada",
    placeholder: "https://meet.google.com/…",
  },
  custom: {
    label: "Otro",
    value: "Indicaciones",
    placeholder: "Te escribimos con los detalles",
  },
};

const initial: EventTypeFormState = { status: "idle" };

export function EventTypeForm({
  defaults,
  publicBase,
  pendingBookings = 0,
}: {
  defaults: EventTypeFormValues;
  publicBase: string;
  /** Upcoming bookings of this service (when editing), to warn before hiding. */
  pendingBookings?: number;
}) {
  const [state, action] = useActionState(saveEventTypeAction, initial);
  const v = { ...defaults, ...(state.values ?? {}) } as Record<
    string,
    string | boolean
  >;
  const str = (key: string) => String(v[key] ?? "");
  const [locationType, setLocationType] = useState(
    str("locationType") || "in_person",
  );
  const errors = state.fields ?? {};
  const [visible, setVisible] = useState(
    v.active === true || v.active === "on",
  );
  const citas =
    pendingBookings === 1
      ? "1 cita pendiente"
      : `${pendingBookings} citas pendientes`;
  const location = locationLabels[locationType] ?? locationLabels.in_person;

  return (
    <form action={action} className="space-y-6" noValidate>
      {defaults.id ? (
        <input type="hidden" name="id" value={defaults.id} />
      ) : null}
      <FormMessage status={state.status} message={state.message} />

      <fieldset className="card grid gap-4 p-5 md:grid-cols-2">
        <legend className="sr-only">Datos del servicio</legend>
        <Field
          label="Nombre"
          name="title"
          defaultValue={str("title")}
          error={errors.title}
          placeholder="Primera visita"
          className="md:col-span-2"
          required
        />
        <Field
          label="Dirección del servicio"
          name="slug"
          defaultValue={str("slug")}
          error={errors.slug}
          hint={`${publicBase}/${str("slug") || "se-genera-con-el-nombre"}`}
        />
        <Field
          label="Duración (minutos)"
          name="durationMinutes"
          type="number"
          min={5}
          max={720}
          step={5}
          defaultValue={str("durationMinutes")}
          error={errors.durationMinutes}
          required
        />
        <Field
          label="Precio total, con impuestos"
          name="price"
          defaultValue={str("price")}
          error={errors.price}
          placeholder="35 €"
          hint="Se ve antes de reservar. Si depende del trabajo, explica cómo se calcula. Si no cobras, pon «Gratis»."
          className="md:col-span-2"
          required
        />
        <Field
          as="textarea"
          label="Descripción (opcional)"
          name="description"
          defaultValue={str("description")}
          error={errors.description}
          className="md:col-span-2"
        />
      </fieldset>

      <fieldset className="card grid gap-4 p-5 md:grid-cols-2">
        <legend className="sr-only">Lugar</legend>
        <Field
          as="select"
          label="Dónde"
          name="locationType"
          value={locationType}
          onChange={(e) => setLocationType(e.currentTarget.value)}
          error={errors.locationType}
        >
          {Object.entries(locationLabels).map(([value, item]) => (
            <option key={value} value={value}>
              {item.label}
            </option>
          ))}
        </Field>
        <Field
          label={location.value}
          name="locationValue"
          defaultValue={str("locationValue")}
          placeholder={location.placeholder}
          error={errors.locationValue}
        />
      </fieldset>

      <fieldset className="card grid gap-4 p-5 md:grid-cols-3">
        <legend className="px-1 font-semibold">Reglas de reserva</legend>
        <Field
          label="Antelación mínima (horas)"
          name="minNoticeHours"
          type="number"
          min={0}
          step={0.5}
          defaultValue={str("minNoticeHours")}
          error={errors.minNoticeMinutes}
          hint="No se puede reservar con menos margen."
        />
        <Field
          label="Reservar hasta (días)"
          name="maxDaysAhead"
          type="number"
          min={1}
          max={365}
          defaultValue={str("maxDaysAhead")}
          error={errors.maxDaysAhead}
          hint="Cuántos días hacia delante."
        />
        <Field
          label="Huecos cada (minutos)"
          name="slotIntervalMinutes"
          type="number"
          min={5}
          step={5}
          defaultValue={str("slotIntervalMinutes")}
          error={errors.slotIntervalMinutes}
          hint="Vacío: igual que la duración."
        />
        <Field
          label="Margen antes (minutos)"
          name="bufferBeforeMinutes"
          type="number"
          min={0}
          max={240}
          step={5}
          defaultValue={str("bufferBeforeMinutes")}
          error={errors.bufferBeforeMinutes}
        />
        <Field
          label="Margen después (minutos)"
          name="bufferAfterMinutes"
          type="number"
          min={0}
          max={240}
          step={5}
          defaultValue={str("bufferAfterMinutes")}
          error={errors.bufferAfterMinutes}
          hint="Para recoger o preparar la siguiente cita."
        />
        <label className="flex items-center gap-2 self-end pb-2 font-semibold">
          <input
            type="checkbox"
            name="active"
            checked={visible}
            onChange={(event) => setVisible(event.target.checked)}
            className="size-5"
          />
          Visible en mi página
        </label>
        {!visible && pendingBookings > 0 ? (
          <div
            role="alert"
            className="col-span-full rounded-lg bg-sun-100 px-4 py-3 text-sm text-ink"
          >
            <p className="font-semibold">Este servicio tiene {citas}.</p>
            <p className="mt-1">
              Si lo ocultas, nadie podrá reservarlo: ni tus clientes en tu
              página ni tu equipo desde el panel. Las {citas} no se cancelan:
              siguen en tu agenda y puedes cambiarlas de hora o cancelarlas una
              a una desde Citas.
            </p>
          </div>
        ) : null}
      </fieldset>

      <div className="flex gap-3">
        <SubmitButton>
          {defaults.id ? "Guardar cambios" : "Crear servicio"}
        </SubmitButton>
        <Link href="/panel/servicios" className="btn btn-secondary">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
