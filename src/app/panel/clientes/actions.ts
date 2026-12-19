"use server";

import { revalidatePath } from "next/cache";
import { requireMembership } from "@/auth/session";
import type { FormState } from "@/lib/form";
import { contacts } from "@/modules/scheduling";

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
