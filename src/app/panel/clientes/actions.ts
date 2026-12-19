"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireMembership } from "@/auth/session";
import { type FormState, formValues } from "@/lib/form";
import {
  ContactEmailTakenError,
  type ContactField,
  contacts,
  parseContactDetails,
} from "@/modules/scheduling";

export type ContactFormState = FormState<ContactField> & {
  /** Set when the email belongs to another client, to link to their card. */
  existingId?: string;
};

export async function saveNotesAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { membership } = await requireMembership();
  const id = String(formData.get("id") ?? "");
  await contacts.updateNotes(
    membership.tenant.id,
    id,
    String(formData.get("notes") ?? ""),
  );
  revalidatePath(`/panel/clientes/${id}`);
  return { status: "ok", message: "Notas guardadas." };
}

/** Creates a client (no id) or edits one (id), then opens their card. */
export async function saveContactAction(
  _prev: ContactFormState,
  formData: FormData,
): Promise<ContactFormState> {
  const { membership } = await requireMembership();
  const tenantId = membership.tenant.id;
  const values = formValues(formData);
  const parsed = parseContactDetails({
    name: values.name ?? "",
    email: values.email ?? "",
    phone: values.phone ?? "",
    tags: values.tags ?? "",
  });
  if (!parsed.ok) {
    return {
      status: "error",
      message: "Revisa los campos marcados.",
      fields: parsed.fields,
      values,
    };
  }

  let id = values.id;
  try {
    if (id) await contacts.update(tenantId, id, parsed.value);
    else id = await contacts.create(tenantId, parsed.value, values.notes);
  } catch (error) {
    if (error instanceof ContactEmailTakenError) {
      return {
        status: "error",
        message: "Ya tienes un cliente con ese correo.",
        fields: { email: "Este correo ya está en otra ficha" },
        existingId: error.existingId ?? undefined,
        values,
      };
    }
    throw error;
  }

  revalidatePath("/panel/clientes");
  revalidatePath(`/panel/clientes/${id}`);
  redirect(`/panel/clientes/${id}${values.id ? "?guardado=1" : ""}`);
}
