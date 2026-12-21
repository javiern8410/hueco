"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/lib/form";
import { ConsentLinkError, consent } from "@/modules/scheduling";

/** The client's own answer. Only a press of the button counts, never a visit. */
export async function answerConsentAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const token = String(formData.get("token") ?? "");
  const yes = formData.get("answer") === "yes";
  try {
    if (yes) await consent().confirmByLink(token);
    else await consent().withdrawByLink(token);
  } catch (error) {
    if (error instanceof ConsentLinkError)
      return { status: "error", message: "Este enlace ya no es válido." };
    throw error;
  }
  redirect(
    `/comunicaciones?t=${encodeURIComponent(token)}&hecho=${yes ? "alta" : "baja"}`,
  );
}
