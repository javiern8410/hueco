import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { requireMembership } from "@/auth/session";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  type Contact,
  ContactNotFoundError,
  contacts,
  InvalidMergeError,
} from "@/modules/scheduling";
import { canManage } from "@/modules/tenancy";
import { PageHeader } from "../../../page-header";
import { mergeContactsAction } from "../../actions";

export const metadata: Metadata = { title: "Fusionar fichas" };

const dash = (value: string | null | undefined) => value || "—";

function CardSummary({ title, contact }: { title: string; contact: Contact }) {
  const rows: [string, string][] = [
    ["Nombre", contact.name],
    ["Correo", dash(contact.email)],
    ["Teléfono", dash(contact.phone)],
    ["Etiquetas", dash(contact.tags.join(", "))],
    ["Notas", dash(contact.notes)],
    ["Comunicaciones", contact.marketingConsent.given ? "Acepta" : "No acepta"],
  ];
  return (
    <section className="card p-5">
      <h2 className="text-lg">{title}</h2>
      <dl className="mt-3 space-y-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-ink-soft">{label}</dt>
            <dd className="whitespace-pre-line break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default async function MergeContactsPage({
  params,
  searchParams,
}: PageProps<"/panel/clientes/[id]/fusionar">) {
  await connection();
  const { membership } = await requireMembership();
  const { id } = await params;
  if (!canManage(membership.role)) redirect(`/panel/clientes/${id}`);
  const tenantId = membership.tenant.id;
  const { con } = await searchParams;
  const other = typeof con === "string" ? con : "";

  const [{ contact }, duplicates, all] = await Promise.all([
    contacts.get(tenantId, id).catch((error) => {
      if (error instanceof ContactNotFoundError) notFound();
      throw error;
    }),
    contacts.duplicatesOf(tenantId, id),
    contacts.exportAll(tenantId),
  ]);
  const preview = other
    ? await contacts.previewMerge(tenantId, id, other).catch((error) => {
        if (
          error instanceof InvalidMergeError ||
          error instanceof ContactNotFoundError
        )
          return null;
        throw error;
      })
    : null;
  const otherBookings = preview
    ? (await contacts.get(tenantId, preview.remove.id)).bookings.length
    : 0;
  const back = `/panel/clientes/${contact.id}`;
  const duplicateIds = new Set(duplicates.map((d) => d.id));
  const options = [
    ...duplicates,
    ...all.filter((c) => c.id !== id && !duplicateIds.has(c.id)),
  ];

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href={back} className="link inline-flex min-h-9 items-center">
          ← {contact.name}
        </Link>
      </p>
      <PageHeader
        title="Fusionar fichas"
        description={`Junta otra ficha de la misma persona en la de ${contact.name}. Se queda esta ficha; la otra se borra y sus citas pasan aquí.`}
      />

      <Form
        action=""
        className="card mb-6 grid items-end gap-4 p-5 sm:grid-cols-[minmax(0,1fr)_auto]"
      >
        <Field
          as="select"
          label="Otra ficha de esta persona"
          name="con"
          defaultValue={preview?.remove.id ?? ""}
          hint={
            duplicates.length > 0
              ? "Arriba, las que se parecen por nombre, correo o teléfono."
              : "No hemos encontrado fichas parecidas; puedes elegir cualquiera."
          }
          required
        >
          <option value="" disabled>
            Elige una ficha
          </option>
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {duplicateIds.has(c.id) ? "Parecida · " : ""}
              {c.name}
              {c.email ? ` · ${c.email}` : ""}
              {c.phone ? ` · ${c.phone}` : ""}
            </option>
          ))}
        </Field>
        <button type="submit" className="btn btn-secondary">
          Ver cómo quedaría
        </button>
      </Form>

      {other && !preview ? (
        <p role="alert" className="mb-6 text-sm text-danger">
          Esa ficha ya no existe o es la misma. Elige otra.
        </p>
      ) : null}

      {preview ? (
        <>
          <div className="grid gap-6 md:grid-cols-3">
            <CardSummary title="Esta ficha" contact={preview.keep} />
            <CardSummary
              title={`Se borra: ${preview.remove.name}`}
              contact={preview.remove}
            />
            <CardSummary title="Así quedará" contact={preview.merged} />
          </div>
          <div className="card mt-6 p-5">
            <p className="text-sm">
              Se queda el nombre de esta ficha. Lo que le falte se completa con
              la otra y las etiquetas y las notas se suman.{" "}
              {otherBookings === 0
                ? "La otra ficha no tiene citas."
                : otherBookings === 1
                  ? "Su cita pasa a esta ficha."
                  : `Sus ${otherBookings} citas pasan a esta ficha.`}{" "}
              La ficha de {preview.remove.name} se borra. No se envía ningún
              correo y no se puede deshacer.
            </p>
            <form action={mergeContactsAction} className="mt-4 flex gap-3">
              <input type="hidden" name="keep" value={preview.keep.id} />
              <input type="hidden" name="remove" value={preview.remove.id} />
              <SubmitButton pendingLabel="Fusionando…">
                Fusionar fichas
              </SubmitButton>
              <Link href={back} className="btn btn-secondary">
                Cancelar
              </Link>
            </form>
          </div>
        </>
      ) : null}
    </>
  );
}
