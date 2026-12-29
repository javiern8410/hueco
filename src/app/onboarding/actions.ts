"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireBusiness, requireUser } from "@/auth/session";
import { product } from "@/config/product";
import { sendEmail } from "@/lib/email";
import { type FormState, formValues } from "@/lib/form";
import { contractFor, plainText } from "@/lib/legal-docs";
import { legalValues } from "@/lib/legal-form";
import {
  AlreadyMemberError,
  ForbiddenError,
  InvalidTenantError,
  type TenantField,
  tenants,
} from "@/modules/tenancy";

export type OnboardingState = FormState<TenantField>;

export async function createTenantAction(
  _prev: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  const user = await requireUser();
  const values = formValues(formData);
  try {
    await tenants.create(user.id, {
      name: values.name ?? "",
      slug: (values.slug ?? "").toLowerCase(),
      timeZone: values.timeZone ?? "",
    });
  } catch (error) {
    if (error instanceof InvalidTenantError)
      return { status: "error", fields: error.fields, values };
    if (!(error instanceof AlreadyMemberError)) throw error;
  }
  redirect("/onboarding");
}

/** The owner identifies the business and accepts the terms and the contract. */
export async function acceptContractAction(
  _prev: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  const { user, membership } = await requireBusiness();
  const values = formValues(formData);
  const ticked = (name: string) => (values[name] === "on") as true;
  const by = user.name || user.email;
  const input = {
    ...legalValues(values),
    terms: ticked("terms"),
    contract: ticked("contract"),
    notHealth: ticked("notHealth"),
  };
  let text: string;
  try {
    const identity = tenants.checkLegal(membership, input);
    text = contractFor({
      ...identity,
      by,
      at: new Date(),
      retentionMonths: Number(input.retentionMonths),
    });
    await tenants.acceptContract(membership, by, input, text);
  } catch (error) {
    if (error instanceof InvalidTenantError)
      return {
        status: "error",
        message: "Revisa los campos marcados.",
        fields: error.fields,
        values,
      };
    if (error instanceof ForbiddenError)
      return {
        status: "error",
        message: "Solo el propietario del negocio puede aceptarlo.",
      };
    throw error;
  }
  // Copy on a durable medium (LSSI-CE arts. 27.4 and 28). It can always be
  // downloaded from the settings, so a failed email does not lose it.
  after(() =>
    sendEmail({
      to: user.email,
      subject: `Tu contrato con ${product.name}`,
      lines: [
        "Hemos recibido tu aceptación. Esta es tu copia; también puedes descargarla en Marca y ajustes, Datos legales y privacidad.",
        ...plainText(text).split(/\n+/),
      ],
    }).catch((error) => console.error("[legal] copy not sent", error)),
  );
  return { status: "ok" };
}
