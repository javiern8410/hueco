import type { EmailMessage } from "@/lib/email";
import { formatRange, timeZoneLabel } from "@/lib/format";
import type { BookingNotifier, TenantContext } from "../application/ports";
import { CONSENT_REQUEST_DAYS } from "../domain/consent";
import { describeLocation } from "./location";

export interface NotifierConfig {
  /** Base URL of the app, for links. */
  appUrl: string;
  send: (message: EmailMessage) => Promise<void>;
}

/**
 * Whoever books online types the name, and nobody has confirmed the address:
 * their words do not go into an email from us. A name the business typed in
 * the panel does.
 */
export function greeting(booking: {
  source: string;
  attendee: { name: string };
}): string {
  return booking.source === "panel"
    ? `Hola, ${booking.attendee.name}:`
    : "Hola:";
}

/** "con Lucía" → "Con Lucía." as a line of its own. */
const whomLine = (withWhom: string | null | undefined) =>
  withWhom ? [`${withWhom.charAt(0).toUpperCase()}${withWhom.slice(1)}.`] : [];

export function manageUrl(appUrl: string, bookingId: string, token: string) {
  return `${appUrl.replace(/\/$/, "")}/reserva/${bookingId}?t=${encodeURIComponent(token)}`;
}

/**
 * Booking emails. They carry the least that is useful: the business opens the
 * panel to see contact details, notes or reasons, which may reveal health data
 * and would otherwise stay in inboxes nobody can erase from here.
 */
export function createEmailBookingNotifier(
  config: NotifierConfig,
): BookingNotifier {
  const { send } = config;
  const appUrl = config.appUrl.replace(/\/$/, "");
  const panelUrl = `${appUrl}/panel`;
  /** Who is responsible for the data, on every email a client gets. */
  const privacyLine = (tenant: TenantContext) =>
    `${tenant.name} es responsable de tus datos. Cómo los usa y cómo ejercer tus derechos: ${appUrl}/${tenant.slug}/privacidad`;

  return {
    async bookingCreated({ booking, eventType, tenant, withWhom }, audience) {
      const when = formatRange(
        booking.startsAt,
        booking.endsAt,
        booking.attendeeTimeZone,
      );
      const where = describeLocation(eventType);
      const link = manageUrl(config.appUrl, booking.id, booking.manageToken);
      const tasks: Promise<void>[] = [];
      const attendeeEmail = booking.attendee.email;
      if (audience.attendee && attendeeEmail) {
        tasks.push(
          send({
            to: attendeeEmail,
            subject: `Cita confirmada con ${tenant.name}`,
            replyTo: tenant.notifyEmail ?? undefined,
            lines: [
              greeting(booking),
              `Tu cita con ${tenant.name} está confirmada.`,
              `${eventType.title}: ${when} (${timeZoneLabel(booking.attendeeTimeZone, booking.startsAt)}).`,
              ...whomLine(withWhom),
              ...(where ? [`Lugar: ${where}`] : []),
              "Si no puedes venir, cambia la hora o cancela desde el enlace para liberar el hueco.",
            ],
            footer: privacyLine(tenant),
            link: { label: "Ver, cambiar o cancelar la cita", href: link },
          }),
        );
      }
      if (audience.business && tenant.notifyEmail) {
        tasks.push(
          send({
            to: tenant.notifyEmail,
            subject: "Nueva cita",
            lines: [
              booking.source === "panel"
                ? `Se ha creado desde el panel una cita de ${eventType.title}.`
                : `Tienes una reserva nueva de ${eventType.title}.`,
              `Cuándo: ${formatRange(booking.startsAt, booking.endsAt, tenant.timeZone)}.`,
              ...whomLine(withWhom),
              ...(booking.notes
                ? ["Ha dejado un comentario: míralo en el panel."]
                : []),
              ...(booking.source === "panel"
                ? [
                    audience.attendee && attendeeEmail
                      ? "Hemos enviado la confirmación al cliente."
                      : "No hemos enviado confirmación al cliente.",
                  ]
                : []),
            ],
            link: {
              label: "Abrir la cita",
              href: `${panelUrl}/citas/${booking.id}`,
            },
          }),
        );
      }
      await Promise.all(tasks);
    },

    async bookingCancelled({ booking, tenant }, audience) {
      const tasks: Promise<void>[] = [];
      if (audience.attendee && booking.attendee.email) {
        tasks.push(
          send({
            to: booking.attendee.email,
            subject: `Cita cancelada con ${tenant.name}`,
            lines: [
              greeting(booking),
              `La cita del ${formatRange(booking.startsAt, booking.endsAt, booking.attendeeTimeZone)} se ha cancelado.`,
              // Only what the business explains; not the client's own words back.
              ...(tenant.actor && booking.cancelReason
                ? [`Motivo: ${booking.cancelReason}`]
                : []),
            ],
            link: {
              label: "Reservar otra cita",
              href: `${appUrl}/${tenant.slug}`,
            },
            footer: privacyLine(tenant),
          }),
        );
      }
      if (audience.business && tenant.notifyEmail) {
        tasks.push(
          send({
            to: tenant.notifyEmail,
            subject: "Cita cancelada",
            lines: [
              `Se ha cancelado la cita del ${formatRange(booking.startsAt, booking.endsAt, tenant.timeZone)}.`,
            ],
            link: {
              label: "Abrir la cita",
              href: `${panelUrl}/citas/${booking.id}`,
            },
          }),
        );
      }
      await Promise.all(tasks);
    },

    async bookingRescheduled(
      {
        booking,
        eventType,
        tenant,
        withWhom,
        previousStartsAt,
        previousEndsAt,
      },
      audience,
    ) {
      const tasks: Promise<void>[] = [];
      const tz = booking.attendeeTimeZone;
      const where = describeLocation(eventType);
      // No actor: the client moved it from their link.
      const byClient = !tenant.actor;
      if (audience.attendee && booking.attendee.email) {
        tasks.push(
          send({
            to: booking.attendee.email,
            subject: `Cita cambiada con ${tenant.name}`,
            replyTo: tenant.notifyEmail ?? undefined,
            lines: [
              greeting(booking),
              byClient
                ? `Has cambiado la hora de tu cita con ${tenant.name}.`
                : `${tenant.name} ha cambiado la hora de tu cita.`,
              `Nueva hora: ${formatRange(booking.startsAt, booking.endsAt, tz)} (${timeZoneLabel(tz, booking.startsAt)}).`,
              `Antes era: ${formatRange(previousStartsAt, previousEndsAt, tz)}.`,
              ...whomLine(withWhom),
              ...(where ? [`Lugar: ${where}`] : []),
              byClient
                ? "Si necesitas cambiarla otra vez, usa el mismo enlace."
                : "Si no te viene bien, cámbiala o cancela desde el enlace, o responde a este correo.",
            ],
            link: {
              label: "Ver, cambiar o cancelar la cita",
              href: manageUrl(config.appUrl, booking.id, booking.manageToken),
            },
            footer: privacyLine(tenant),
          }),
        );
      }
      if (audience.business && tenant.notifyEmail) {
        tasks.push(
          send({
            to: tenant.notifyEmail,
            subject: "Cita cambiada",
            lines: [
              byClient
                ? `El cliente ha cambiado la hora de una cita de ${eventType.title}.`
                : "Se ha cambiado una cita desde el panel.",
              `Nueva hora: ${formatRange(booking.startsAt, booking.endsAt, tenant.timeZone)}.`,
              `Antes era: ${formatRange(previousStartsAt, previousEndsAt, tenant.timeZone)}.`,
              ...whomLine(withWhom),
              ...(byClient
                ? []
                : [
                    audience.attendee && booking.attendee.email
                      ? "Hemos avisado al cliente por correo."
                      : "No hemos avisado al cliente: hazlo tú si hace falta.",
                  ]),
            ],
            link: {
              label: "Abrir la cita",
              href: `${panelUrl}/citas/${booking.id}`,
            },
          }),
        );
      }
      await Promise.all(tasks);
    },

    async bookingResourceChanged({ booking, eventType, tenant, withWhom }) {
      const email = booking.attendee.email;
      if (!email) return;
      const tz = booking.attendeeTimeZone;
      await send({
        to: email,
        subject: `Cita cambiada con ${tenant.name}`,
        replyTo: tenant.notifyEmail ?? undefined,
        lines: [
          greeting(booking),
          `${tenant.name} ha cambiado quién te atiende. La hora es la misma.`,
          `${eventType.title}: ${formatRange(booking.startsAt, booking.endsAt, tz)} (${timeZoneLabel(tz, booking.startsAt)}).`,
          ...whomLine(withWhom),
          "Si no te viene bien, cámbiala o cancela desde el enlace, o responde a este correo.",
        ],
        link: {
          label: "Ver, cambiar o cancelar la cita",
          href: manageUrl(config.appUrl, booking.id, booking.manageToken),
        },
        footer: privacyLine(tenant),
      });
    },

    async bookingReminder({ booking, eventType, tenant, withWhom }) {
      const email = booking.attendee.email;
      if (!email) return;
      const tz = booking.attendeeTimeZone;
      const where = describeLocation(eventType);
      // Only the client: the business sees its day in the panel.
      await send({
        to: email,
        subject: `Recordatorio: tu cita de mañana con ${tenant.name}`,
        replyTo: tenant.notifyEmail ?? undefined,
        lines: [
          greeting(booking),
          `Te recordamos tu cita con ${tenant.name}.`,
          `${eventType.title}: ${formatRange(booking.startsAt, booking.endsAt, tz)} (${timeZoneLabel(tz, booking.startsAt)}).`,
          ...whomLine(withWhom),
          ...(where ? [`Lugar: ${where}`] : []),
          "Si no puedes venir, cambia la hora o cancela desde el enlace para liberar el hueco.",
        ],
        link: {
          label: "Ver, cambiar o cancelar la cita",
          href: manageUrl(config.appUrl, booking.id, booking.manageToken),
        },
        footer: privacyLine(tenant),
      });
    },

    async consentRequested({ contact, tenant, token }) {
      if (!contact.email) return;
      // Only the question: any offer in here would already be advertising.
      await send({
        to: contact.email,
        subject: `Confirma si quieres recibir correos de ${tenant.name}`,
        lines: [
          `Hemos recibido una petición para enviar novedades y ofertas de ${tenant.name} a esta dirección.`,
          `Si la has hecho tú, confírmala en los próximos ${CONSENT_REQUEST_DAYS} días. Podrás darte de baja cuando quieras desde el mismo enlace.`,
          "Si no has sido tú o has cambiado de idea, no hagas nada: no recibirás ningún correo comercial.",
        ],
        link: {
          label: "Ver y confirmar",
          href: `${appUrl}/comunicaciones?t=${encodeURIComponent(token)}`,
        },
        footer: privacyLine(tenant),
      });
    },
  };
}

/** Used when no email provider is configured: logs instead of sending. */
export const logBookingNotifier: BookingNotifier = {
  async bookingCreated({ booking, eventType }) {
    console.info(
      `[scheduling] booking ${booking.id} created for ${eventType.slug} (email off)`,
    );
  },
  async bookingCancelled({ booking }) {
    console.info(`[scheduling] booking ${booking.id} cancelled (email off)`);
  },
  async bookingRescheduled({ booking }) {
    console.info(`[scheduling] booking ${booking.id} rescheduled (email off)`);
  },
  async bookingResourceChanged({ booking }) {
    console.info(
      `[scheduling] booking ${booking.id} resource changed (email off)`,
    );
  },
  async bookingReminder({ booking }) {
    console.info(`[scheduling] booking ${booking.id} reminded (email off)`);
  },
  async consentRequested() {
    console.info("[scheduling] consent requested (email off)");
  },
};
