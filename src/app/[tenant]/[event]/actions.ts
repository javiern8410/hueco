"use server";

import { redirect } from "next/navigation";
import { type FormState, formValues } from "@/lib/form";
import { tenantContext } from "@/lib/tenant-context";
import {
  type BookingField,
  booking,
  EventTypeUnavailableError,
  InvalidBookingError,
  SlotUnavailableError,
} from "@/modules/scheduling";
import { TenantNotFoundError, tenants } from "@/modules/tenancy";

export type BookingFormState = FormState<BookingField>;

// Driving adapter: the public booking form. No login: the attendee gets a
// secret manage link instead.
export async function bookAction(
  _prev: BookingFormState,
  formData: FormData,
): Promise<BookingFormState> {
  const values = formValues(formData);
  // Spam trap: a hidden field people never fill in.
  if (values.website)
    return {
      status: "error",
      message: "No hemos podido completar la reserva.",
    };

  let id: string;
  let token: string;
  try {
    const tenant = await tenants.bySlug(values.tenant ?? "");
    const created = await booking().book(
      await tenantContext(tenant),
      values.event ?? "",
      {
        name: values.name ?? "",
        email: values.email ?? "",
        phone: values.phone ?? "",
        notes: values.notes ?? "",
        start: values.start ?? "",
        timeZone: values.timeZone ?? "",
        marketingConsent: values.marketingConsent === "on",
      },
    );
    id = created.id;
    token = created.manageToken;
  } catch (error) {
    if (error instanceof InvalidBookingError) {
      return {
        status: "error",
        message: "Revisa los campos marcados.",
        fields: error.fields,
        values,
      };
    }
    if (error instanceof SlotUnavailableError) {
      return {
        status: "error",
        message: "Ese hueco acaba de ocuparse. Elige otra hora, por favor.",
        values,
      };
    }
    if (
      error instanceof EventTypeUnavailableError ||
      error instanceof TenantNotFoundError
    ) {
      return {
        status: "error",
        message: "Este servicio ya no admite reservas online.",
      };
    }
    throw error;
  }
  redirect(`/reserva/${id}?t=${encodeURIComponent(token)}&nueva=1`);
}
