"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form";
import { BookingNotCancellableError, booking } from "@/modules/scheduling";
import { bookingForAttendee } from "./data";

export async function cancelByAttendeeAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const token = String(formData.get("token") ?? "");
  const { ctx } = await bookingForAttendee(id, token);
  try {
    await booking().cancelByAttendee(
      ctx,
      id,
      token,
      String(formData.get("reason") ?? "") || null,
    );
  } catch (error) {
    if (error instanceof BookingNotCancellableError) {
      return {
        status: "error",
        message:
          error.reason === "in_the_past"
            ? "Esta cita ya ha pasado."
            : "Esta cita ya estaba cancelada.",
      };
    }
    throw error;
  }
  revalidatePath(`/reserva/${id}`);
  return {
    status: "ok",
    message: "Cita cancelada. Te hemos enviado un correo de confirmación.",
  };
}
