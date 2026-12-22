"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { withinLimit } from "@/auth/limits";
import type { FormState } from "@/lib/form";
import {
  BookingNotCancellableError,
  BookingStateError,
  booking,
  EventTypeUnavailableError,
  SlotUnavailableError,
} from "@/modules/scheduling";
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

export async function rescheduleByAttendeeAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const token = String(formData.get("token") ?? "");
  const { ctx } = await bookingForAttendee(id, token);
  // Moving it again and again would keep other people's times busy.
  if (!(await withinLimit("reschedule", id, { max: 5, minutes: 24 * 60 })))
    return {
      status: "error",
      message: `Has cambiado esta cita muchas veces hoy. Escribe o llama a ${ctx.name}.`,
    };
  try {
    await booking().rescheduleByAttendee(
      ctx,
      id,
      token,
      String(formData.get("start") ?? ""),
    );
  } catch (error) {
    if (error instanceof SlotUnavailableError)
      return {
        status: "error",
        message: "Esa hora ya no está libre. Elige otra.",
      };
    if (
      error instanceof BookingStateError ||
      error instanceof EventTypeUnavailableError
    )
      return {
        status: "error",
        message: `Esta cita ya no se puede cambiar online. Escribe o llama a ${ctx.name}.`,
      };
    throw error;
  }
  redirect(`/reserva/${id}?t=${encodeURIComponent(token)}&cambiada=1`);
}
