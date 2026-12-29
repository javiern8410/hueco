"use client";

import { type ReactNode, useActionState, useEffect, useId } from "react";
import { LegalFields } from "@/components/legal-fields";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { product } from "@/config/product";
import { acceptContractAction, type OnboardingState } from "./actions";

const NEXT = "/panel/servicios?bienvenida=1";

const initial: OnboardingState = { status: "idle" };

function Accept({
  name,
  checked,
  error,
  children,
}: {
  name: string;
  checked: boolean;
  error?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div>
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name={name}
          defaultChecked={checked}
          className="mt-0.5 size-5 shrink-0"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? id : undefined}
        />
        <span>{children}</span>
      </label>
      {error ? (
        <p id={id} className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const Text = ({ doc, children }: { doc: string; children: ReactNode }) => (
  <a href={`/legal/${doc}`} target="_blank" rel="noopener" className="link">
    {children}
  </a>
);

export function AcceptContractForm({
  defaults,
}: {
  defaults: Record<string, string>;
}) {
  const [state, action] = useActionState(acceptContractAction, initial);
  const done = state.status === "ok";
  // A full load, not a client navigation: whoever came through /panel still
  // has it mounted (hidden) with its redirect to this page, which would win.
  useEffect(() => {
    if (done) window.location.assign(NEXT);
  }, [done]);
  if (done)
    return (
      <p role="status">
        Contrato aceptado.{" "}
        <a href={NEXT} className="link">
          Ir a tus servicios
        </a>
      </p>
    );
  const v = state.values ?? defaults;
  const errors = state.fields ?? {};
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage status={state.status} message={state.message} />
      <LegalFields values={v} errors={errors} />
      <fieldset className="space-y-3 border-t border-line pt-4">
        <legend className="sr-only">Aceptación</legend>
        <Accept
          name="notHealth"
          checked={v.notHealth === "on"}
          error={errors.notHealth}
        >
          Mi negocio no es un centro ni un profesional sanitario, y no guardaré
          datos de salud en {product.name}.
        </Accept>
        <Accept name="terms" checked={v.terms === "on"} error={errors.terms}>
          Acepto las <Text doc="condiciones">condiciones de uso</Text>.
        </Accept>
        <Accept
          name="contract"
          checked={v.contract === "on"}
          error={errors.contract}
        >
          Puedo obligar a mi negocio y acepto en su nombre el{" "}
          <Text doc="contrato-encargado">
            contrato de encargado del tratamiento
          </Text>
          .
        </Accept>
      </fieldset>
      <SubmitButton className="btn btn-primary w-full">
        Aceptar y continuar
      </SubmitButton>
      <p className="hint">Te enviaremos una copia por correo.</p>
    </form>
  );
}
