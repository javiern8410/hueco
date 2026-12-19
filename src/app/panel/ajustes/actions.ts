"use server";

import { revalidatePath } from "next/cache";
import { requireMembership } from "@/auth/session";
import { type FormState, formValues } from "@/lib/form";
import {
  ForbiddenError,
  InvalidTenantError,
  type TenantField,
  tenants,
} from "@/modules/tenancy";

export type BrandingState = FormState<TenantField>;

export async function saveBrandingAction(
  _prev: BrandingState,
  formData: FormData,
): Promise<BrandingState> {
  const { membership } = await requireMembership();
  const values = formValues(formData);
  try {
    await tenants.updateBranding(membership, {
      name: values.name ?? "",
      brandColor: values.brandColor ?? "",
      logoUrl: values.logoUrl ?? "",
      timeZone: values.timeZone ?? "",
      welcomeMessage: values.welcomeMessage ?? "",
      notifyEmail: values.notifyEmail ?? "",
      panelMaxDaysAhead: values.panelMaxDaysAhead ?? "",
    });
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
        message:
          "Solo el propietario o un administrador puede cambiar la marca.",
      };
    throw error;
  }
  revalidatePath("/panel", "layout");
  revalidatePath(`/${membership.tenant.slug}`, "layout");
  return { status: "ok", message: "Cambios guardados.", values };
}
