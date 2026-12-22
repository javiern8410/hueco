"use client";

import { useActionState, useState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { COMMON_TIME_ZONES } from "@/lib/time-zones";
import { type BrandingState, saveBrandingAction } from "./actions";

const initial: BrandingState = { status: "idle" };

export interface BrandingValues {
  name: string;
  brandColor: string;
  logoUrl: string;
  timeZone: string;
  welcomeMessage: string;
  notifyEmail: string;
  panelMaxDaysAhead: string;
  /** "on" or "" (an unticked box is not sent). */
  remindersEnabled?: string;
}

/** Same rule as the server (textOnBrand): white or near-black, whichever reads better. */
function textOn(hex: string) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return "#FFFFFF";
  const lum = (i: number) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const l = 0.2126 * lum(1) + 0.7152 * lum(3) + 0.0722 * lum(5);
  return 1.05 / (l + 0.05) >= (l + 0.05) / (0.0092 + 0.05)
    ? "#FFFFFF"
    : "#111827";
}

export function BrandingForm({
  defaults,
  ownerEmail,
}: {
  defaults: BrandingValues;
  ownerEmail: string;
}) {
  const [state, action] = useActionState(saveBrandingAction, initial);
  const v = { ...defaults, ...(state.values ?? {}) } as Record<string, string>;
  const [color, setColor] = useState(v.brandColor);
  const [name, setName] = useState(v.name);
  const [picked, setPicked] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const logo = removed ? "" : (picked ?? defaults.logoUrl);
  const errors = state.fields ?? {};

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <form action={action} className="card space-y-4 p-5" noValidate>
        <FormMessage status={state.status} message={state.message} />
        <Field
          label="Nombre del negocio"
          name="name"
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
          error={errors.name}
          required
        />
        <div>
          <label htmlFor="field-brandColor" className="label">
            Color de marca
          </label>
          <div className="flex items-center gap-3">
            <input
              type="color"
              aria-label="Elegir color"
              value={/^#[0-9a-f]{6}$/i.test(color) ? color : "#3450B0"}
              onChange={(e) => setColor(e.currentTarget.value.toUpperCase())}
              className="h-11 w-14 cursor-pointer rounded-lg border border-line bg-surface p-1"
            />
            <input
              id="field-brandColor"
              name="brandColor"
              value={color}
              onChange={(e) => setColor(e.currentTarget.value)}
              className="input w-36 font-mono"
              aria-invalid={errors.brandColor ? true : undefined}
            />
          </div>
          {errors.brandColor ? (
            <p className="field-error">{errors.brandColor}</p>
          ) : null}
        </div>
        <Field
          label="Logo (opcional)"
          name="logo"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            setPicked(file ? URL.createObjectURL(file) : null);
            setRemoved(false);
          }}
          hint="PNG, JPG o WebP de hasta 300 KB."
          error={errors.logoUrl}
        />
        {defaults.logoUrl ? (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="removeLogo"
              checked={removed}
              onChange={(e) => setRemoved(e.currentTarget.checked)}
              className="size-5"
            />
            Quitar el logo
          </label>
        ) : null}
        <Field
          as="textarea"
          label="Mensaje de bienvenida (opcional)"
          name="welcomeMessage"
          defaultValue={v.welcomeMessage}
          error={errors.welcomeMessage}
          hint="Aparece en tu página de reservas."
        />
        <Field
          as="select"
          label="Zona horaria"
          name="timeZone"
          defaultValue={v.timeZone}
          error={errors.timeZone}
        >
          {(COMMON_TIME_ZONES.some((z) => z.value === v.timeZone)
            ? COMMON_TIME_ZONES
            : [{ value: v.timeZone, label: v.timeZone }, ...COMMON_TIME_ZONES]
          ).map((zone) => (
            <option key={zone.value} value={zone.value}>
              {zone.label}
            </option>
          ))}
        </Field>
        <Field
          label="Correo para avisos de citas"
          name="notifyEmail"
          type="email"
          defaultValue={v.notifyEmail}
          placeholder={ownerEmail}
          hint="Vacío: los avisos van a tu correo de acceso."
          error={errors.notifyEmail}
        />
        <Field
          label="Días vista para citas desde el panel"
          name="panelMaxDaysAhead"
          type="number"
          inputMode="numeric"
          min={1}
          max={730}
          defaultValue={v.panelMaxDaysAhead}
          hint="Hasta cuántos días en el futuro puede dar cita tu equipo (por defecto, 90). Lo que reservan tus clientes en tu página lo decide cada servicio."
          error={errors.panelMaxDaysAhead}
        />
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            name="remindersEnabled"
            defaultChecked={v.remindersEnabled === "on"}
            className="mt-1 size-5 accent-primary"
          />
          <span>
            Recordar la cita a tus clientes el día antes
            <span className="hint block">
              Les llega un correo por la tarde con la hora y el enlace para
              cambiarla o cancelarla. Así hay menos citas a las que nadie viene.
            </span>
          </span>
        </label>
        <SubmitButton>Guardar</SubmitButton>
      </form>

      <aside aria-label="Vista previa" className="space-y-2">
        <p className="text-sm font-semibold text-ink-soft">Vista previa</p>
        <div className="card overflow-hidden">
          <div className="h-2" style={{ background: color }} />
          <div className="space-y-3 p-5">
            <div className="flex items-center gap-3">
              {logo ? (
                // biome-ignore lint/performance/noImgElement: a local preview or our own small image
                <img
                  src={logo}
                  alt=""
                  className="size-10 rounded-lg object-contain"
                />
              ) : (
                <span
                  className="grid size-10 place-items-center rounded-lg font-bold"
                  style={{ background: color, color: textOn(color) }}
                >
                  {name.trim().charAt(0).toUpperCase() || "?"}
                </span>
              )}
              <span className="font-display text-lg font-bold">
                {name || "Tu negocio"}
              </span>
            </div>
            <p className="text-sm text-ink-soft">Primera visita · 30 min</p>
            <span
              className="btn btn-sm"
              style={{ background: color, color: textOn(color) }}
            >
              10:30
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
}
