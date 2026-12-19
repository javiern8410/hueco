import { formatRange, timeZoneLabel } from "@/lib/format";
import type { BookingNotifier } from "../application/ports";
import { describeLocation } from "./location";

export interface EmailConfig {
  apiKey: string;
  from: string;
  /** Base URL of the app, for manage links. */
  appUrl: string;
  fetch?: typeof fetch;
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export function manageUrl(appUrl: string, bookingId: string, token: string) {
  return `${appUrl.replace(/\/$/, "")}/reserva/${bookingId}?t=${encodeURIComponent(token)}`;
}

interface Message {
  to: string;
  subject: string;
  lines: string[];
  link?: { label: string; href: string };
  replyTo?: string;
}

/** Booking emails through Resend's HTTP API (no SDK needed). */
export function createEmailBookingNotifier(
  config: EmailConfig,
): BookingNotifier {
  const send = async (message: Message) => {
    const text = [
      ...message.lines,
      ...(message.link
        ? ["", `${message.link.label}: ${message.link.href}`]
        : []),
    ].join("\n");
    const html = [
      ...message.lines.map((line) => `<p>${escapeHtml(line)}</p>`),
      ...(message.link
        ? [
            `<p><a href="${escapeHtml(message.link.href)}">${escapeHtml(message.link.label)}</a></p>`,
          ]
        : []),
    ].join("");
    const response = await (config.fetch ?? fetch)(
      "https://api.resend.com/emails",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: config.from,
          to: [message.to],
          subject: message.subject,
          text,
          html,
          ...(message.replyTo ? { reply_to: message.replyTo } : {}),
        }),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!response.ok) {
      throw new Error(`Resend answered ${response.status}`);
    }
  };

  const panelUrl = `${config.appUrl.replace(/\/$/, "")}/panel`;

  return {
    async bookingCreated({ booking, eventType, tenant }, audience) {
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
            subject: `Cita confirmada: ${eventType.title} con ${tenant.name}`,
            replyTo: tenant.notifyEmail ?? undefined,
            lines: [
              `Hola, ${booking.attendee.name}:`,
              `Tu cita con ${tenant.name} está confirmada.`,
              `${eventType.title}: ${when} (${timeZoneLabel(booking.attendeeTimeZone, booking.startsAt)}).`,
              ...(where ? [`Lugar: ${where}`] : []),
              "Si no puedes venir, cancela desde el enlace para liberar el hueco.",
            ],
            link: { label: "Ver o cancelar la cita", href: link },
          }),
        );
      }
      if (audience.business && tenant.notifyEmail) {
        const contact = [attendeeEmail, booking.attendee.phone]
          .filter(Boolean)
          .join(", ");
        tasks.push(
          send({
            to: tenant.notifyEmail,
            subject: `Nueva cita: ${eventType.title} · ${booking.attendee.name}`,
            replyTo: attendeeEmail ?? undefined,
            lines: [
              booking.source === "panel"
                ? `Se ha creado desde el panel una cita de ${eventType.title} para ${booking.attendee.name}${contact ? ` (${contact})` : ""}.`
                : `${booking.attendee.name}${contact ? ` (${contact})` : ""} ha reservado ${eventType.title}.`,
              `Cuándo: ${formatRange(booking.startsAt, booking.endsAt, tenant.timeZone)}.`,
              ...(booking.notes ? [`Notas: ${booking.notes}`] : []),
              ...(booking.source === "panel"
                ? [
                    audience.attendee && attendeeEmail
                      ? "Hemos enviado la confirmación al cliente."
                      : "No hemos enviado confirmación al cliente.",
                  ]
                : []),
            ],
            link: {
              label:
                booking.source === "panel" ? "Abrir la cita" : "Abrir el panel",
              href:
                booking.source === "panel"
                  ? `${panelUrl}/citas/${booking.id}`
                  : panelUrl,
            },
          }),
        );
      }
      await Promise.all(tasks);
    },

    async bookingCancelled({ booking, eventType, tenant }, audience) {
      const tasks: Promise<void>[] = [];
      if (audience.attendee && booking.attendee.email) {
        tasks.push(
          send({
            to: booking.attendee.email,
            subject: `Cita cancelada: ${eventType.title} con ${tenant.name}`,
            lines: [
              `Hola, ${booking.attendee.name}:`,
              `La cita del ${formatRange(booking.startsAt, booking.endsAt, booking.attendeeTimeZone)} se ha cancelado.`,
              ...(booking.cancelReason
                ? [`Motivo: ${booking.cancelReason}`]
                : []),
            ],
            link: {
              label: "Reservar otra cita",
              href: `${config.appUrl.replace(/\/$/, "")}/${tenant.slug}`,
            },
          }),
        );
      }
      if (audience.business && tenant.notifyEmail) {
        tasks.push(
          send({
            to: tenant.notifyEmail,
            subject: `Cita cancelada: ${eventType.title} · ${booking.attendee.name}`,
            lines: [
              `Se ha cancelado la cita de ${booking.attendee.name} del ${formatRange(booking.startsAt, booking.endsAt, tenant.timeZone)}.`,
              ...(booking.cancelReason
                ? [`Motivo: ${booking.cancelReason}`]
                : []),
            ],
          }),
        );
      }
      await Promise.all(tasks);
    },

    async bookingRescheduled(
      { booking, eventType, tenant, previousStartsAt, previousEndsAt },
      audience,
    ) {
      const tasks: Promise<void>[] = [];
      const tz = booking.attendeeTimeZone;
      const where = describeLocation(eventType);
      if (audience.attendee && booking.attendee.email) {
        tasks.push(
          send({
            to: booking.attendee.email,
            subject: `Cita cambiada: ${eventType.title} con ${tenant.name}`,
            replyTo: tenant.notifyEmail ?? undefined,
            lines: [
              `Hola, ${booking.attendee.name}:`,
              `${tenant.name} ha cambiado la hora de tu cita.`,
              `Nueva hora: ${formatRange(booking.startsAt, booking.endsAt, tz)} (${timeZoneLabel(tz, booking.startsAt)}).`,
              `Antes era: ${formatRange(previousStartsAt, previousEndsAt, tz)}.`,
              ...(where ? [`Lugar: ${where}`] : []),
              "Si no te viene bien, cancela desde el enlace o responde a este correo.",
            ],
            link: {
              label: "Ver o cancelar la cita",
              href: manageUrl(config.appUrl, booking.id, booking.manageToken),
            },
          }),
        );
      }
      if (audience.business && tenant.notifyEmail) {
        tasks.push(
          send({
            to: tenant.notifyEmail,
            subject: `Cita cambiada: ${eventType.title} · ${booking.attendee.name}`,
            lines: [
              `Se ha cambiado desde el panel la cita de ${booking.attendee.name}.`,
              `Nueva hora: ${formatRange(booking.startsAt, booking.endsAt, tenant.timeZone)}.`,
              `Antes era: ${formatRange(previousStartsAt, previousEndsAt, tenant.timeZone)}.`,
              audience.attendee && booking.attendee.email
                ? "Hemos avisado al cliente por correo."
                : "No hemos avisado al cliente: hazlo tú si hace falta.",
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
};
