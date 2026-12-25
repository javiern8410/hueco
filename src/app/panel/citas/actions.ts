"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type FormState, formValues } from "@/lib/form";
import { panelContext } from "@/lib/panel-context";
import {
  BookingNotFoundError,
  BookingStateError,
  booking,
  InvalidStaffBookingError,
  SlotUnavailableError,
  type StaffBookingField,
} from "@/modules/scheduling";

export type StaffBookingFormState = FormState<StaffBookingField>;

const context = panelContext;

function refresh(bookingId: string, contactId?: string | null) {
  revalidatePath("/panel");
  revalidatePath(`/panel/citas/${bookingId}`);
  revalidatePath("/panel/clientes");
  if (contactId) revalidatePath(`/panel/clientes/${contactId}`);
}

const taken = (values: Record<string, string>): StaffBookingFormState => ({
  status: "error",
  message: "Esa hora acaba de ocuparse o ya no está libre. Elige otra.",
  fields: { start: "Elige otra hora" },
  values,
});

/** A booking made by the team (phone, walk-in). Opens it when done. */
export async function createBookingAction(
  _prev: StaffBookingFormState,
  formData: FormData,
): Promise<StaffBookingFormState> {
  const tenant = await context();
  const values = formValues(formData);
  let id: string;
  let contactId: string | null;
  try {
    const created = await booking().bookByStaff(tenant, {
      eventTypeId: values.eventTypeId ?? "",
      start: values.start ?? "",
      resourceId: values.resourceId || undefined,
      contactId: values.contactId || undefined,
      contact: {
        name: values.name ?? "",
        email: values.email ?? "",
        phone: values.phone ?? "",
      },
      internalNote: values.internalNote ?? "",
      notifyAttendee: values.notify === "on",
    });
    id = created.id;
    contactId = created.contactId;
  } catch (error) {
    if (error instanceof InvalidStaffBookingError) {
      return {
        status: "error",
        message: "Revisa los campos marcados.",
        fields: error.fields,
        values,
      };
    }
    if (error instanceof SlotUnavailableError) return taken(values);
    throw error;
  }
  refresh(id, contactId);
  redirect(`/panel/citas/${id}?creada=1`);
}

/** Moves an upcoming booking to another free time. */
export async function rescheduleAction(
  _prev: StaffBookingFormState,
  formData: FormData,
): Promise<StaffBookingFormState> {
  const tenant = await context();
  const values = formValues(formData);
  const id = values.id ?? "";
  let contactId: string | null;
  try {
    const moved = await booking().reschedule(
      tenant,
      id,
      values.start ?? "",
      values.notify === "on",
    );
    contactId = moved.contactId;
  } catch (error) {
    if (error instanceof InvalidStaffBookingError) {
      return {
        status: "error",
        message: "Elige la nueva hora.",
        fields: error.fields,
        values,
      };
    }
    if (error instanceof SlotUnavailableError) return taken(values);
    if (error instanceof BookingStateError) {
      return {
        status: "error",
        message: "Esta cita ya no se puede cambiar: ha empezado o se canceló.",
        values,
      };
    }
    throw error;
  }
  refresh(id, contactId);
  redirect(`/panel/citas/${id}?cambiada=1`);
}

/** Same time, another chair or professional free then. */
export async function changeResourceAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const tenant = await context();
  const id = String(formData.get("id") ?? "");
  const resourceId = String(formData.get("resourceId") ?? "");
  try {
    const moved = await booking().changeResource(tenant, id, resourceId);
    refresh(id, moved.contactId);
  } catch (error) {
    if (error instanceof SlotUnavailableError)
      return {
        status: "error",
        message: "Ese puesto acaba de ocuparse a esa hora. Elige otro.",
      };
    if (error instanceof BookingStateError)
      return {
        status: "error",
        message: "Esta cita ya no se puede cambiar: ha empezado o se canceló.",
      };
    if (error instanceof BookingNotFoundError) redirect("/panel");
    throw error;
  }
  return { status: "ok", message: "Puesto cambiado." };
}

/** "No vino" and its undo. */
export async function setAttendanceAction(formData: FormData) {
  const tenant = await context();
  const id = String(formData.get("id") ?? "");
  const attended = formData.get("attended") === "yes";
  try {
    const updated = attended
      ? await booking().markAttended(tenant, id)
      : await booking().markNoShow(tenant, id);
    refresh(id, updated.contactId);
  } catch (error) {
    // Changed meanwhile or not ours: the refreshed page shows the truth.
    if (
      !(
        error instanceof BookingStateError ||
        error instanceof BookingNotFoundError
      )
    )
      throw error;
    revalidatePath(`/panel/citas/${id}`);
  }
}

export async function saveBookingNoteAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const tenant = await context();
  const id = String(formData.get("id") ?? "");
  const updated = await booking().setInternalNote(
    tenant,
    id,
    String(formData.get("internalNote") ?? ""),
  );
  refresh(id, updated.contactId);
  return { status: "ok", message: "Nota guardada." };
}
