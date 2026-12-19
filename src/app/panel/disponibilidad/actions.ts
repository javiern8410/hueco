"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMembership } from "@/auth/session";
import type { FormState } from "@/lib/form";
import { availability, InvalidScheduleError } from "@/modules/scheduling";
import { canManage, ForbiddenError } from "@/modules/tenancy";

export type ScheduleState = FormState;

const payloadSchema = z.object({
  timeZone: z.string(),
  days: z.array(
    z.object({
      weekday: z.number(),
      ranges: z.array(z.object({ start: z.string(), end: z.string() })),
    }),
  ),
});

export async function saveScheduleAction(
  _prev: ScheduleState,
  formData: FormData,
): Promise<ScheduleState> {
  const { membership } = await requireMembership();
  if (!canManage(membership.role)) throw new ForbiddenError();
  let payload: z.infer<typeof payloadSchema>;
  try {
    payload = payloadSchema.parse(
      JSON.parse(String(formData.get("schedule") ?? "")),
    );
  } catch {
    return {
      status: "error",
      message: "No hemos podido leer el horario. Recarga la página.",
    };
  }
  try {
    await availability.save(membership.tenant.id, payload);
  } catch (error) {
    if (error instanceof InvalidScheduleError)
      return { status: "error", message: error.reason };
    throw error;
  }
  revalidatePath("/panel/disponibilidad");
  return { status: "ok", message: "Horario guardado." };
}
