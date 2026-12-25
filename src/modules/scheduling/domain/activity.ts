// Domain: pure TypeScript. The log of what happened to a client's card.

/** Who did it. Null: the client, from the public page or their email link. */
export interface Actor {
  readonly userId: string;
  readonly name: string;
}

export type ActivityAction =
  | "contact_created"
  | "contact_updated"
  | "notes_updated"
  | "consent_requested"
  | "consent_given"
  | "consent_withdrawn"
  | "contact_merged"
  | "contact_restricted"
  | "contact_unrestricted"
  | "data_exported"
  | "booked_online"
  | "booking_created"
  | "booking_rescheduled"
  | "booking_cancelled"
  | "booking_no_show"
  | "booking_attended"
  | "booking_note"
  | "booking_resource_changed";

export interface ActivityEntry {
  readonly id: string;
  readonly tenantId: string;
  readonly contactId: string;
  readonly actor: Actor | null;
  readonly action: ActivityAction;
  /** Short, plain text: what changed (never the content of notes). */
  readonly detail: string | null;
  readonly createdAt: Date;
}

/** "lun 4 ene, 9:00" in the business's time zone, for activity details. */
export function formatWhen(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(instant)
    .replace(/\./g, "")
    .replace(/^(\p{L}+),/u, "$1");
}

/** What each action reads like in the card's activity list. */
export const ACTIVITY_LABELS: Record<ActivityAction, string> = {
  contact_created: "Ficha creada",
  contact_updated: "Datos cambiados",
  notes_updated: "Notas cambiadas",
  consent_requested: "Permiso comercial pedido, sin confirmar",
  consent_given: "Acepta comunicaciones comerciales",
  consent_withdrawn: "Retira el permiso de comunicaciones",
  contact_merged: "Ficha fusionada",
  contact_restricted: "Uso de los datos limitado",
  contact_unrestricted: "Fin de la limitación",
  data_exported: "Descargados los datos del cliente",
  booked_online: "Reserva online",
  booking_created: "Cita creada en el panel",
  booking_rescheduled: "Cita cambiada de hora",
  booking_cancelled: "Cita cancelada",
  booking_no_show: "Marcada como «No vino»",
  booking_attended: "Deshecho «No vino»",
  booking_note: "Nota interna de cita",
  booking_resource_changed: "Cita cambiada de puesto",
};
