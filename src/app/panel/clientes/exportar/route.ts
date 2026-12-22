import { requireMembership } from "@/auth/session";
import { toCsv } from "@/lib/csv";
import { actorOf } from "@/lib/panel-context";
import { contacts, zonedParts } from "@/modules/scheduling";
import { canManage } from "@/modules/tenancy";

/** Local date and time in the business zone, e.g. "2026-12-21 13:00". */
function localDateTime(date: Date | null, timeZone: string): string {
  if (!date) return "";
  const { date: day, minutes } = zonedParts(date, timeZone);
  const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  return `${day} ${hh}:${mm}`;
}

/** Every client of the business as CSV (portability, backups, Excel). */
export async function GET() {
  const { user, membership } = await requireMembership();
  // A full export is a bulk copy of personal data: owners and admins only.
  if (!canManage(membership.role)) {
    return new Response("No tienes permiso para exportar clientes.", {
      status: 403,
    });
  }
  const { id, timeZone, slug } = membership.tenant;
  const list = await contacts.exportAll(id);
  await contacts.recordExport(id, actorOf(user), "clients");
  const csv = toCsv([
    [
      "Nombre",
      "Correo",
      "Teléfono",
      "Etiquetas",
      "Citas confirmadas",
      "Ausencias",
      "Última cita",
      "Próxima cita",
      "Cliente desde",
      "Acepta comunicaciones",
      "Fecha del permiso",
      "Uso limitado",
      "Notas",
    ],
    ...list.map((c) => [
      c.name,
      c.email,
      c.phone,
      c.tags.join(", "),
      c.bookingsCount,
      c.noShowCount,
      localDateTime(c.lastBookingAt, timeZone),
      localDateTime(c.nextBookingAt, timeZone),
      localDateTime(c.createdAt, timeZone).slice(0, 10),
      c.marketingConsent.given ? "Sí" : "No",
      localDateTime(c.marketingConsent.at, timeZone),
      c.restrictedAt ? "Sí" : "No",
      c.notes,
    ]),
  ]);
  const today = zonedParts(new Date(), timeZone).date;
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="clientes-${slug}-${today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
