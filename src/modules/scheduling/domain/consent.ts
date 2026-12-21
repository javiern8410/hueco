// Domain: pure TypeScript. Consent to marketing emails that can be proved
// (RGPD art. 7.1, LSSI-CE arts. 21 and 22): the client is asked with exact
// words, answers from their own email and can take it back as easily.
import { addMonths } from "./blocking";

export interface ConsentEvent {
  readonly id: string;
  readonly tenantId: string;
  readonly contactId: string;
  /** requested: waiting for the client's answer; it is not consent yet. */
  readonly kind: "requested" | "confirmed" | "withdrawn";
  /** online: ticked when booking; panel: told to the team; email: their link. */
  readonly source: "online" | "panel" | "email";
  /** The exact words shown to the client. */
  readonly text: string | null;
  /** The address the consent is for. */
  readonly email: string | null;
  /** Secret of the client's link. Only on "requested". */
  readonly token: string | null;
  readonly actorName: string | null;
  readonly createdAt: Date;
}

/** Shown next to the checkbox and kept as proof: one source for both. */
export const consentText = (business: string) =>
  `Quiero recibir ofertas y novedades de ${business} por correo electrónico. Tengo más de 14 años. Puedo darme de baja cuando quiera.`;

/** An unanswered request stops being valid after a week. */
export const CONSENT_REQUEST_DAYS = 7;

const DAY = 24 * 60 * 60 * 1000;

export const requestExpired = (request: ConsentEvent, now: Date) =>
  now.getTime() - request.createdAt.getTime() > CONSENT_REQUEST_DAYS * DAY;

/** The team cannot ask again within a month, so nobody is pestered. */
export const teamCanAsk = (last: ConsentEvent | undefined, now: Date) =>
  !last || addMonths(last.createdAt, 1) <= now;

/** Ticking the box again resends the email, once a day at most. */
export const canResend = (last: ConsentEvent | undefined, now: Date) =>
  !last || now.getTime() - last.createdAt.getTime() >= DAY;

export class ConsentRequestError extends Error {
  constructor(
    readonly reason: "no_email" | "asked_recently" | "already_given",
  ) {
    super(`Consent cannot be requested: ${reason}`);
    this.name = "ConsentRequestError";
  }
}

export class ConsentLinkError extends Error {
  constructor(readonly reason: "not_found" | "expired") {
    super(`Consent link: ${reason}`);
    this.name = "ConsentLinkError";
  }
}
