"use server";

import { redirect } from "next/navigation";
import { asInvitee, requireUser } from "@/auth/session";
import type { FormState } from "@/lib/form";
import { contacts } from "@/modules/scheduling";
import {
  AlreadyMemberError,
  InvitationEmailMismatchError,
  InvitationNotFoundError,
  team,
} from "@/modules/tenancy";

/** Joins the business that invited this account, then opens its panel. */
export async function acceptInvitationAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();
  try {
    const tenant = await team.accept(
      asInvitee(user),
      String(formData.get("id") ?? ""),
    );
    await contacts.recordTeamChange(
      tenant.id,
      { userId: user.id, name: user.name },
      "team_joined",
      user.name,
    );
  } catch (error) {
    if (error instanceof InvitationNotFoundError)
      return {
        status: "error",
        message:
          "Esta invitación ya no vale: caducó, se anuló o ya se usó. Pide que te la reenvíen.",
      };
    if (error instanceof InvitationEmailMismatchError)
      return {
        status: "error",
        message:
          "Esta invitación es para otro correo. Entra con la cuenta de ese correo.",
      };
    if (error instanceof AlreadyMemberError)
      return {
        status: "error",
        message:
          "Tu cuenta ya pertenece a un negocio. Cada cuenta trabaja en uno solo.",
      };
    throw error;
  }
  redirect("/panel");
}
