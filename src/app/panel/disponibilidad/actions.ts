"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMembership } from "@/auth/session";
import type { FormState } from "@/lib/form";
import { tenantContext } from "@/lib/tenant-context";
import {
  availability,
  DateExceptionNotFoundError,
  DateExceptionOverlapError,
  InvalidScheduleError,
} from "@/modules/scheduling";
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
    await availability.save(membership.tenant.id, {
      ...payload,
      timeZone: membership.tenant.timeZone,
    });
  } catch (error) {
    if (error instanceof InvalidScheduleError)
      return { status: "error", message: error.reason };
    throw error;
  }
  revalidatePath("/panel/disponibilidad");
  return { status: "ok", message: "Horario guardado." };
}

export type ClosedDayState = FormState<"startsOn" | "endsOn" | "ranges">;

const citas = (n: number) => (n === 1 ? "1 cita" : `${n} citas`);

/** Closes days or gives them other hours. Bookings on them are kept. */
export async function addClosedDayAction(
  _prev: ClosedDayState,
  formData: FormData,
): Promise<ClosedDayState> {
  const { membership } = await requireMembership();
  if (!canManage(membership.role)) throw new ForbiddenError();
  const text = (key: string) => String(formData.get(key) ?? "");
  const values = {
    startsOn: text("startsOn"),
    endsOn: text("endsOn"),
    mode: text("mode"),
    start1: text("start1"),
    end1: text("end1"),
    start2: text("start2"),
    end2: text("end2"),
    note: text("note"),
  };
  const ranges =
    values.mode === "open"
      ? [
          { start: values.start1, end: values.end1 },
          { start: values.start2, end: values.end2 },
        ].filter((r) => r.start || r.end)
      : [];
  if (values.mode === "open" && ranges.length === 0)
    return {
      status: "error",
      message: "Indica el horario de esos días o márcalos como cerrados.",
      fields: { ranges: "Pon al menos un tramo" },
      values,
    };
  try {
    const { bookings } = await availability.addException(
      await tenantContext(membership.tenant),
      {
        startsOn: values.startsOn,
        endsOn: values.endsOn,
        ranges,
        note: values.note,
      },
    );
    revalidatePath("/panel/disponibilidad");
    return {
      status: "ok",
      message:
        bookings > 0
          ? `Guardado. Esos días ya tenías ${citas(bookings)}: no se cancelan. Cámbialas o cancélalas desde Citas.`
          : "Guardado. Esos días ya no se ofrecen con el horario de siempre.",
    };
  } catch (error) {
    if (error instanceof DateExceptionOverlapError)
      return {
        status: "error",
        message:
          "Alguno de esos días ya tiene su propio horario. Bórralo antes.",
        fields: { startsOn: "Coincide con otro periodo" },
        values,
      };
    if (error instanceof InvalidScheduleError)
      return { status: "error", message: `${error.reason}.`, values };
    throw error;
  }
}

export async function removeClosedDayAction(formData: FormData) {
  const { membership } = await requireMembership();
  if (!canManage(membership.role)) throw new ForbiddenError();
  try {
    await availability.removeException(
      membership.tenant.id,
      String(formData.get("id") ?? ""),
    );
  } catch (error) {
    // Already gone (two tabs): nothing to do.
    if (!(error instanceof DateExceptionNotFoundError)) throw error;
  }
  revalidatePath("/panel/disponibilidad");
}
