"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { withinLimit } from "@/auth/limits";
import { requireMembership } from "@/auth/session";
import { type FormState, formValues } from "@/lib/form";
import { sendInvitationEmail } from "@/lib/invitation-email";
import { contacts } from "@/modules/scheduling";
import {
  ForbiddenError,
  InvalidInvitationError,
  type InvitableRole,
  type InvitationField,
  InvitationNotFoundError,
  ROLE_LABELS,
  team,
} from "@/modules/tenancy";

export type InviteState = FormState<InvitationField>;
export type TeamActionState = FormState;

const PATH = "/panel/equipo/acceso";
/** Invitation emails a business can send in a day, resends included. */
const DAILY_INVITATIONS = 50;

async function context() {
  const { user, membership } = await requireMembership();
  const actor = { userId: user.id, name: user.name };
  return { user, membership, actor };
}

const role = (value: FormDataEntryValue | null): InvitableRole | null =>
  value === "admin" || value === "member" ? value : null;

async function overDailyLimit(tenantId: string) {
  return !(await withinLimit("team-invite", tenantId, {
    max: DAILY_INVITATIONS,
    minutes: 24 * 60,
  }));
}

const NOT_SENT =
  "La invitación está creada, pero no hemos podido enviar el correo. Prueba con «Reenviar» dentro de un rato.";
const TOO_MANY = `Hoy ya se han enviado ${DAILY_INVITATIONS} invitaciones desde tu negocio. Prueba mañana.`;

export async function inviteAction(
  _prev: InviteState,
  formData: FormData,
): Promise<InviteState> {
  const { membership, actor } = await context();
  const values = formValues(formData);
  if (await overDailyLimit(membership.tenant.id))
    return { status: "error", message: TOO_MANY, values };
  try {
    const { invitation, token } = await team.invite(membership, actor, {
      email: values.email,
      role: values.role,
    });
    await contacts.recordTeamChange(
      membership.tenant.id,
      actor,
      "team_invited",
      ROLE_LABELS[invitation.role],
    );
    revalidatePath(PATH);
    try {
      await sendInvitationEmail(invitation, token, membership.tenant);
    } catch (error) {
      console.error("[team] invitation email failed", error);
      return { status: "error", message: NOT_SENT };
    }
    return {
      status: "ok",
      message: `Invitación enviada a ${invitation.email}. Caduca en 7 días.`,
    };
  } catch (error) {
    if (error instanceof InvalidInvitationError)
      return {
        status: "error",
        message: "Revisa los campos marcados.",
        fields: error.fields,
        values,
      };
    throw error;
  }
}

export async function resendInvitationAction(
  _prev: TeamActionState,
  formData: FormData,
): Promise<TeamActionState> {
  const { membership, actor } = await context();
  if (await overDailyLimit(membership.tenant.id))
    return { status: "error", message: TOO_MANY };
  try {
    const { invitation, token } = await team.resend(
      membership,
      actor,
      String(formData.get("id") ?? ""),
    );
    revalidatePath(PATH);
    try {
      await sendInvitationEmail(invitation, token, membership.tenant);
    } catch (error) {
      console.error("[team] invitation email failed", error);
      return { status: "error", message: NOT_SENT };
    }
    return { status: "ok", message: "Reenviada, con un enlace nuevo." };
  } catch (error) {
    if (error instanceof InvitationNotFoundError)
      return { status: "error", message: "Esa invitación ya no existe." };
    throw error;
  }
}

export async function revokeInvitationAction(formData: FormData) {
  const { membership, actor } = await context();
  try {
    const revoked = await team.revoke(
      membership,
      String(formData.get("id") ?? ""),
    );
    await contacts.recordTeamChange(
      membership.tenant.id,
      actor,
      "team_invitation_cancelled",
      ROLE_LABELS[revoked.role],
    );
  } catch (error) {
    // Already gone: nothing to do.
    if (!(error instanceof InvitationNotFoundError)) throw error;
  }
  revalidatePath(PATH);
}

/** The row goes away with the person, so the page says it. */
export async function removeMemberAction(formData: FormData) {
  const { membership, actor } = await context();
  const removed = await team.remove(
    membership,
    String(formData.get("userId") ?? ""),
  );
  await contacts.recordTeamChange(
    membership.tenant.id,
    actor,
    "team_removed",
    removed.name,
  );
  revalidatePath(PATH);
  redirect(`${PATH}?quitado=1`);
}

export async function changeRoleAction(
  _prev: TeamActionState,
  formData: FormData,
): Promise<TeamActionState> {
  const { membership, actor } = await context();
  const next = role(formData.get("role"));
  if (!next) return { status: "error", message: "Elige un rol." };
  try {
    const changed = await team.changeRole(
      membership,
      String(formData.get("userId") ?? ""),
      next,
    );
    await contacts.recordTeamChange(
      membership.tenant.id,
      actor,
      "team_role_changed",
      `${changed.name}: ${ROLE_LABELS[next]}`,
    );
    revalidatePath(PATH);
    return {
      status: "ok",
      message: `${changed.name} es ahora ${ROLE_LABELS[next].toLowerCase()}.`,
    };
  } catch (error) {
    if (error instanceof ForbiddenError)
      return {
        status: "error",
        message: "Solo el propietario cambia los roles.",
      };
    throw error;
  }
}
