"use server";

import { revalidatePath } from "next/cache";
import { requireMembership } from "@/auth/session";
import { type FormState, formValues } from "@/lib/form";
import { legalValues } from "@/lib/legal-form";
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
  const logo = formData.get("logo");
  try {
    if (values.removeLogo === "on") await tenants.saveLogo(membership, null);
    else if (logo instanceof File && logo.size > 0)
      await tenants.saveLogo(
        membership,
        new Uint8Array(await logo.arrayBuffer()),
      );
    // The logo's address has just changed: do not save the old one over it.
    const current = {
      ...membership,
      tenant: {
        ...membership.tenant,
        logoUrl: (await tenants.byId(membership.tenant.id)).logoUrl,
      },
    };
    await tenants.updateBranding(current, {
      name: values.name ?? "",
      brandColor: values.brandColor ?? "",
      timeZone: values.timeZone ?? "",
      welcomeMessage: values.welcomeMessage ?? "",
      notifyEmail: values.notifyEmail ?? "",
      panelMaxDaysAhead: values.panelMaxDaysAhead ?? "",
      remindersEnabled: values.remindersEnabled === "on",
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

export async function saveLegalAction(
  _prev: BrandingState,
  formData: FormData,
): Promise<BrandingState> {
  const { user, membership } = await requireMembership();
  const values = formValues(formData);
  try {
    await tenants.updateLegal(
      membership,
      user.name || user.email,
      legalValues(values),
    );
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
        message: "Solo el propietario puede cambiar estos datos.",
      };
    throw error;
  }
  revalidatePath("/panel", "layout");
  revalidatePath(`/${membership.tenant.slug}`, "layout");
  return { status: "ok", message: "Cambios guardados.", values };
}
