// Domain: pure TypeScript. Someone a business asks to join its panel.

import { z } from "zod";
import type { Role } from "./tenant";

/** Nobody is invited as owner: there is one, the person who signed up. */
export type InvitableRole = Exclude<Role, "owner">;

/** Days a link works. After that it is deleted by the daily clean-up. */
export const INVITATION_DAYS = 7;
/** Pending at once per business: enough for a team, not for a mailing. */
export const MAX_PENDING_INVITATIONS = 20;

export interface Invitation {
  readonly id: string;
  readonly tenantId: string;
  /** Lower case. Only an account with this address, confirmed, can accept. */
  readonly email: string;
  readonly role: InvitableRole;
  /** SHA-256 of the secret in the link: the link itself is never stored. */
  readonly tokenHash: string;
  /** Who invited, as written then (it goes in the email). */
  readonly invitedByName: string;
  readonly createdAt: Date;
  readonly expiresAt: Date;
}

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Propietario",
  admin: "Administrador",
  member: "Miembro",
};

export type InvitationField = "email" | "role";

export class InvalidInvitationError extends Error {
  constructor(readonly fields: Partial<Record<InvitationField, string>>) {
    super(`Invalid invitation: ${Object.keys(fields).join(", ")}`);
    this.name = "InvalidInvitationError";
  }
}

/** Unknown, expired, already used or with another secret: all the same. */
export class InvitationNotFoundError extends Error {
  constructor() {
    super("Invitation not found");
    this.name = "InvitationNotFoundError";
  }
}

/** The account signed in is not the address invited (or is not confirmed). */
export class InvitationEmailMismatchError extends Error {
  constructor() {
    super("The invitation is for another email address");
    this.name = "InvitationEmailMismatchError";
  }
}

const invitationSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, "Máximo 254 caracteres")
    .pipe(z.email("Revisa el correo electrónico")),
  role: z.enum(["admin", "member"], { error: "Elige un rol" }),
});

export type InvitationInput = { email?: string; role?: string };

export function parseInvitation(input: InvitationInput): {
  email: string;
  role: InvitableRole;
} {
  const result = invitationSchema.safeParse(input);
  if (!result.success) {
    const fields: Partial<Record<InvitationField, string>> = {};
    for (const issue of result.error.issues)
      fields[issue.path[0] as InvitationField] ??= issue.message;
    throw new InvalidInvitationError(fields);
  }
  return result.data;
}

export const isExpired = (invitation: Invitation, now: Date) =>
  invitation.expiresAt.getTime() <= now.getTime();

/** "a…@dominio.es": enough to recognise it, for someone signed in as another. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  return `${local.slice(0, 1)}…@${domain}`;
}
