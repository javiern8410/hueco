import { product } from "@/config/product";
import { formatShortDateTime } from "@/lib/format";
import { ACTIVITY_LABELS, type contacts } from "@/modules/scheduling";
import type { Tenant, TenantLegal } from "@/modules/tenancy";

export type ClientData = Awaited<ReturnType<typeof contacts.dataOf>>;

/** Without the secrets of the links: whoever has them can cancel bookings. */
export const exportable = ({
  contact,
  bookings,
  activity,
  consent,
}: ClientData) => ({
  ficha: contact,
  citas: bookings.map(({ manageToken: _token, ...rest }) => rest),
  permisos: consent.map(({ token: _token, ...rest }) => rest),
  actividad: activity,
});

const CONSENT = {
  requested: "Se le pidió confirmar",
  confirmed: "Aceptó",
  withdrawn: "Se dio de baja",
} as const;
const STATUS = {
  confirmed: "confirmada",
  cancelled: "cancelada",
  no_show: "no vino",
} as const;

/** The answer to a request for access (RGPD art. 15), to read. */
export function readable(
  data: ClientData,
  tenant: Tenant & { legal: TenantLegal },
  now: Date,
): string {
  const { contact: c, bookings, consent, activity } = data;
  const at = (date: Date) => formatShortDateTime(date, tenant.timeZone);
  const list = (items: string[]) =>
    items.length ? items.map((item) => `- ${item}`).join("\n") : "- Nada.";
  return [
    `Datos personales de ${c.name} en ${tenant.name}`,
    `Copia del ${at(now)}.`,
    `RESPONSABLE\n${tenant.legal.name}, NIF ${tenant.legal.taxId}\n${tenant.legal.address}\n${tenant.legal.privacyEmail}`,
    `FICHA\n${list([
      `Nombre: ${c.name}`,
      `Correo: ${c.email ?? "no consta"}`,
      `Teléfono: ${c.phone ?? "no consta"}`,
      `Etiquetas: ${c.tags.join(", ") || "ninguna"}`,
      `Notas: ${c.notes ?? "ninguna"}`,
      `Desde: ${at(c.createdAt)}`,
      ...(c.restrictedAt ? [`Uso limitado desde: ${at(c.restrictedAt)}`] : []),
    ])}`,
    `CITAS\n${list(
      bookings.map((b) =>
        [
          `${at(b.startsAt)}, ${b.eventTitle}, ${STATUS[b.status]}`,
          b.source === "panel" ? "creada por el negocio" : "reservada en línea",
          b.notes ? `tu comentario: ${b.notes}` : null,
          b.internalNote ? `nota del negocio: ${b.internalNote}` : null,
          b.cancelReason ? `motivo: ${b.cancelReason}` : null,
        ]
          .filter(Boolean)
          .join(". "),
      ),
    )}`,
    `PERMISO PARA COMUNICACIONES COMERCIALES\nAhora: ${c.marketingConsent.given ? "sí" : "no"}\n${list(
      consent.map(
        (e) =>
          `${at(e.createdAt)}: ${CONSENT[e.kind]}${e.email ? ` (${e.email})` : ""}${e.text ? `. Texto: «${e.text}»` : ""}`,
      ),
    )}`,
    `ACTIVIDAD\n${list(
      activity.map(
        (e) =>
          `${at(e.createdAt)}: ${ACTIVITY_LABELS[e.action]}${e.detail ? ` (${e.detail})` : ""}`,
      ),
    )}`,
    `INFORMACIÓN SOBRE EL USO\n${list([
      "Para qué: gestionar tus citas y, solo si lo aceptas, enviarte ofertas y novedades.",
      "De dónde salen: de ti, al reservar, o del negocio, cuando hablas con él.",
      `Quién los recibe: ${product.company} (${product.name}), que da el servicio de agenda, y sus proveedores Vercel, Databricks (Neon) y Resend, de Estados Unidos, con las garantías del RGPD.`,
      `Cuánto tiempo: ${tenant.retentionMonths} meses desde tu última cita. Después quedan bloqueados hasta 3 años.`,
      "No hay decisiones automatizadas.",
      `Puedes pedir que se corrijan, se borren o se limite su uso, oponerte y llevártelos, escribiendo a ${tenant.legal.privacyEmail}. También puedes reclamar ante la Agencia Española de Protección de Datos (https://www.aepd.es).`,
    ])}`,
  ].join("\n\n");
}
