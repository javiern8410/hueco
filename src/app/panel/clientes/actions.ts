"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireMembership } from "@/auth/session";
import { type FormState, formValues } from "@/lib/form";
import { actorOf } from "@/lib/panel-context";
import {
  ContactEmailTakenError,
  type ContactField,
  ContactHasPendingBookingsError,
  ContactNotFoundError,
  contacts,
  ErasureNotConfirmedError,
  InvalidMergeError,
  parseContactDetails,
} from "@/modules/scheduling";
import { canManage } from "@/modules/tenancy";

export type ContactFormState = FormState<ContactField> & {
  /** Set when the email belongs to another client, to link to their card. */
  existingId?: string;
};

export async function saveNotesAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { user, membership } = await requireMembership();
  const id = String(formData.get("id") ?? "");
  await contacts.updateNotes(
    membership.tenant.id,
    id,
    String(formData.get("notes") ?? ""),
    actorOf(user),
  );
  revalidatePath(`/panel/clientes/${id}`);
  return { status: "ok", message: "Notas guardadas." };
}

/** Creates a client (no id) or edits one (id), then opens their card. */
export async function saveContactAction(
  _prev: ContactFormState,
  formData: FormData,
): Promise<ContactFormState> {
  const { user, membership } = await requireMembership();
  const tenantId = membership.tenant.id;
  const actor = actorOf(user);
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
    if (id) await contacts.update(tenantId, id, parsed.value, actor);
    else
      id = await contacts.create(tenantId, parsed.value, values.notes, actor);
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

/** Merging and erasing touch personal data in bulk: owners and admins only. */
async function manager() {
  const { user, membership } = await requireMembership();
  if (!canManage(membership.role)) redirect("/panel/clientes");
  return { tenantId: membership.tenant.id, actor: actorOf(user) };
}

/** Records the client's yes or no to marketing emails, told to the team. */
export async function setConsentAction(formData: FormData) {
  const { user, membership } = await requireMembership();
  const id = String(formData.get("id") ?? "");
  await contacts.setConsent(
    membership.tenant.id,
    id,
    formData.get("given") === "1",
    actorOf(user),
  );
  revalidatePath(`/panel/clientes/${id}`);
  revalidatePath("/panel/clientes");
}

/** Joins `remove` into `keep` and opens the remaining card. */
export async function mergeContactsAction(formData: FormData) {
  const { tenantId, actor } = await manager();
  const keep = String(formData.get("keep") ?? "");
  const remove = String(formData.get("remove") ?? "");
  try {
    await contacts.merge(tenantId, keep, remove, actor);
  } catch (error) {
    // The other card is already gone (double click, another tab): show what is left.
    if (
      !(
        error instanceof InvalidMergeError ||
        error instanceof ContactNotFoundError
      )
    )
      throw error;
  }
  revalidatePath("/panel/clientes");
  revalidatePath(`/panel/clientes/${keep}`);
  redirect(`/panel/clientes/${keep}?fusionada=1`);
}

export type EraseFormState = FormState<"confirmName">;

/** Right to erasure. Needs the client's name typed back. */
export async function eraseContactAction(
  _prev: EraseFormState,
  formData: FormData,
): Promise<EraseFormState> {
  const { tenantId } = await manager();
  const id = String(formData.get("id") ?? "");
  const typed = String(formData.get("confirmName") ?? "");
  try {
    await contacts.erase(tenantId, id, typed);
  } catch (error) {
    if (error instanceof ErasureNotConfirmedError)
      return {
        status: "error",
        message: "El nombre no coincide.",
        fields: { confirmName: "Escribe el nombre tal como aparece arriba" },
        values: { confirmName: typed },
      };
    if (error instanceof ContactHasPendingBookingsError)
      return {
        status: "error",
        message: `Tiene ${error.pending === 1 ? "1 cita pendiente" : `${error.pending} citas pendientes`}. Cancélalas antes de eliminar la ficha.`,
      };
    if (!(error instanceof ContactNotFoundError)) throw error;
  }
  revalidatePath("/panel/clientes");
  revalidatePath("/panel");
  redirect("/panel/clientes?eliminado=1");
}
