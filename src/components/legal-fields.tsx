import { Field } from "@/components/ui/field";

export type LegalValues = Record<
  | "legalName"
  | "taxId"
  | "legalAddress"
  | "privacyEmail"
  | "legalExtra"
  | "dpoContact"
  | "retentionMonths",
  string
>;

/** The business's identity and how long it keeps its clients' data. */
export function LegalFields({
  values: v,
  errors,
}: {
  values: Partial<LegalValues>;
  errors: Partial<Record<string, string>>;
}) {
  return (
    <>
      <Field
        label="Razón social, o tu nombre y apellidos si eres autónomo"
        name="legalName"
        defaultValue={v.legalName}
        error={errors.legalName}
        required
      />
      <Field
        label="NIF"
        name="taxId"
        defaultValue={v.taxId}
        error={errors.taxId}
        required
      />
      <Field
        label="Domicilio"
        name="legalAddress"
        defaultValue={v.legalAddress}
        error={errors.legalAddress}
        autoComplete="street-address"
        hint="Calle, número, código postal y ciudad."
        required
      />
      <Field
        label="Correo para temas de privacidad"
        name="privacyEmail"
        type="email"
        defaultValue={v.privacyEmail}
        error={errors.privacyEmail}
        hint="Aquí te escribirán tus clientes para ver, corregir o borrar sus datos."
        required
      />
      <p className="rounded-lg bg-sun-100 px-4 py-3 text-sm">
        La ley obliga a mostrar estos datos en tu página de reservas. Si eres
        autónomo, también se verán tu NIF y el domicilio que pongas.
      </p>
      <Field
        as="select"
        label="Borrar los datos de un cliente tras su última cita"
        name="retentionMonths"
        defaultValue={v.retentionMonths || "36"}
        error={errors.retentionMonths}
        hint="Lo decides tú y debes poder justificarlo. Proponemos 36 meses, pero no es un plazo legal. Se aplica solo, sin preguntarte."
      >
        <option value="12">A los 12 meses</option>
        <option value="24">A los 24 meses</option>
        <option value="36">A los 36 meses</option>
      </Field>
      <details className="text-sm">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">
          Solo si te corresponde: registro mercantil, colegio o delegado de
          protección de datos
        </summary>
        <div className="mt-2 space-y-4 text-base">
          <Field
            label="Datos registrales o de colegiación (opcional)"
            name="legalExtra"
            defaultValue={v.legalExtra}
            error={errors.legalExtra}
          />
          <Field
            label="Contacto del delegado de protección de datos (opcional)"
            name="dpoContact"
            defaultValue={v.dpoContact}
            error={errors.dpoContact}
          />
        </div>
      </details>
    </>
  );
}
