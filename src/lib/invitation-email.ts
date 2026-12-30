import "server-only";
import { product } from "@/config/product";
import { sendEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { type Invitation, ROLE_LABELS, type Tenant } from "@/modules/tenancy";

/** The address of an invitation's page, with its secret. */
export const invitationUrl = (invitation: Invitation, token: string) =>
  `${env().NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/invitacion/${invitation.id}?t=${encodeURIComponent(token)}`;

/** Transactional: the person asked for nothing, so it says who and why. */
export function sendInvitationEmail(
  invitation: Invitation,
  token: string,
  tenant: Tenant,
) {
  return sendEmail({
    to: invitation.email,
    subject: `${invitation.invitedByName} te invita al panel de ${tenant.name}`,
    lines: [
      `${invitation.invitedByName} te invita a entrar en el panel de citas de ${tenant.name} en ${product.name}, como ${ROLE_LABELS[invitation.role].toLowerCase()}.`,
      "Podrás ver y gestionar sus citas y los datos de sus clientes. Úsalos solo para tu trabajo en el negocio y no los compartas.",
      "Para aceptar, entra o crea tu cuenta con este mismo correo. La invitación caduca en 7 días.",
    ],
    link: {
      label: "Ver la invitación",
      href: invitationUrl(invitation, token),
    },
    footer: `Si no conoces a ${tenant.name}, ignora este correo: sin aceptar no se crea ninguna cuenta.`,
  });
}
