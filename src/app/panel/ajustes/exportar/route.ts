import { requireMembership } from "@/auth/session";
import { exportable } from "@/lib/client-data";
import { download } from "@/lib/download";
import { actorOf } from "@/lib/panel-context";
import { tenantContext } from "@/lib/tenant-context";
import { availability, contacts, eventTypes } from "@/modules/scheduling";
import { canManage, tenants } from "@/modules/tenancy";

/** Everything the business has here, to take it elsewhere (RGPD art. 28.3.g). */
export async function GET() {
  const { user, membership } = await requireMembership();
  const { tenant, role } = membership;
  if (!canManage(role))
    return new Response("No tienes permiso para exportar el negocio.", {
      status: 403,
    });
  const [services, schedule, clients, team] = await Promise.all([
    eventTypes.list(tenant.id),
    availability.get(await tenantContext(tenant)),
    contacts.allData(tenant.id),
    tenants.members(tenant.id),
  ]);
  await contacts.recordExport(tenant.id, actorOf(user), "business");
  const body = {
    formato: "guardahora-1",
    exportado: new Date(),
    negocio: tenant,
    equipo: team.map(({ userId: _id, ...person }) => person),
    servicios: services,
    horario: schedule,
    clientes: clients.map(exportable),
  };
  return download(
    JSON.stringify(body, null, 2),
    `guardahora-${tenant.slug}-${new Date().toISOString().slice(0, 10)}.json`,
    "application/json",
  );
}
