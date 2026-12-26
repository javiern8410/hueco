"use server";

import { redirect } from "next/navigation";
import { withinLimit } from "@/auth/limits";
import { clientIp } from "@/lib/client-ip";
import { type FormState, formValues } from "@/lib/form";
import { tenantContext } from "@/lib/tenant-context";
import {
  type BookingField,
  booking,
  ContactRestrictedError,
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
    // No contract, no clients' data (RGPD art. 28.3).
    if (!tenant.legal) throw new EventTypeUnavailableError();
    // Nobody can fill a calendar or flood an inbox that is not theirs.
    const email = (values.email ?? "").trim().toLowerCase();
    const [ipOk, emailOk, inboxOk] = await Promise.all([
      withinLimit("book", `${tenant.id}|${await clientIp()}`, {
        max: 10,
        minutes: 60,
      }),
      withinLimit("book-email", `${tenant.id}|${email}`, {
        max: 5,
        minutes: 24 * 60,
      }),
      // Across all businesses too: one inbox cannot be flooded from many.
      withinLimit("book-inbox", inboxOf(email), { max: 10, minutes: 24 * 60 }),
    ]);
    if (!ipOk || !emailOk || !inboxOk)
      return {
        status: "error",
        message:
          "Has hecho muchas reservas seguidas. Prueba más tarde o contacta con el negocio.",
        values,
      };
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
      { resourceId: values.resourceId || undefined },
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
    if (error instanceof ContactRestrictedError) {
      return {
        status: "error",
        message:
          "No podemos tomar esta reserva online. Ponte en contacto con el negocio.",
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

/** The inbox an address reaches: "ana+x@" and, at Gmail, "a.na@" are Ana's. */
function inboxOf(email: string): string {
  const [local = "", domain = ""] = email.split("@");
  const base = local.split("+")[0] ?? "";
  const gmail = domain === "gmail.com" || domain === "googlemail.com";
  return `${gmail ? base.replaceAll(".", "") : base}@${gmail ? "gmail.com" : domain}`;
}
