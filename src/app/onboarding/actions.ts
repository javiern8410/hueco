"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/auth/session";
import { type FormState, formValues } from "@/lib/form";
import {
  AlreadyMemberError,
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
  redirect("/panel/servicios?bienvenida=1");
}
