"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireMembership } from "@/auth/session";
import { type FormState, formValues } from "@/lib/form";
import {
  type EventTypeField,
  type EventTypeInput,
  eventTypes,
  InvalidEventTypeError,
} from "@/modules/scheduling";
import { canManage, ForbiddenError } from "@/modules/tenancy";

export type EventTypeFormState = FormState<EventTypeField>;

function toInput(values: Record<string, string>): EventTypeInput {
  return {
    title: values.title ?? "",
    slug: (values.slug ?? "").toLowerCase(),
    description: values.description ?? "",
    price: values.price ?? "",
    durationMinutes: values.durationMinutes ?? "",
    locationType: (values.locationType ??
      "in_person") as EventTypeInput["locationType"],
    locationValue: values.locationValue ?? "",
    bufferBeforeMinutes: values.bufferBeforeMinutes || "0",
    bufferAfterMinutes: values.bufferAfterMinutes || "0",
    minNoticeMinutes: String(
      Math.round(Number(values.minNoticeHours || "0") * 60),
    ),
    maxDaysAhead: values.maxDaysAhead ?? "",
    slotIntervalMinutes: values.slotIntervalMinutes ?? "",
    active: values.active === "on",
  };
}

async function manager() {
  const { membership } = await requireMembership();
  if (!canManage(membership.role)) throw new ForbiddenError();
  return membership.tenant.id;
}

export async function saveEventTypeAction(
  _prev: EventTypeFormState,
  formData: FormData,
): Promise<EventTypeFormState> {
  const tenantId = await manager();
  const values = formValues(formData);
  const id = values.id;
  try {
    if (id) await eventTypes.update(tenantId, id, toInput(values));
    else await eventTypes.create(tenantId, toInput(values));
  } catch (error) {
    if (error instanceof InvalidEventTypeError) {
      return {
        status: "error",
        message: "Revisa los campos marcados.",
        fields: error.fields,
        values,
      };
    }
    throw error;
  }
  revalidatePath("/panel/servicios");
  redirect("/panel/servicios");
}

export async function deleteEventTypeAction(formData: FormData) {
  const tenantId = await manager();
  await eventTypes.remove(tenantId, String(formData.get("id") ?? ""));
  revalidatePath("/panel/servicios");
  redirect("/panel/servicios");
}
