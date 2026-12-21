import { requireMembership } from "@/auth/session";
import { exportable, readable } from "@/lib/client-data";
import { download } from "@/lib/download";
import { actorOf } from "@/lib/panel-context";
import { ContactNotFoundError, contacts } from "@/modules/scheduling";
import { canManage } from "@/modules/tenancy";

/** One client's data: to read, or ?formato=json for portability. */
export async function GET(
  request: Request,
  { params }: RouteContext<"/panel/clientes/[id]/datos">,
) {
  const { user, membership } = await requireMembership();
  const { tenant, role } = membership;
  if (!canManage(role))
    return new Response("No tienes permiso para descargar estos datos.", {
      status: 403,
    });
  const { id } = await params;
  try {
    const data = await contacts.dataOf(tenant.id, id, actorOf(user));
    const name = `datos-cliente-${id.slice(0, 8)}`;
    return new URL(request.url).searchParams.get("formato") === "json"
      ? download(
          JSON.stringify(exportable(data), null, 2),
          `${name}.json`,
          "application/json",
        )
      : download(readable(data, tenant, new Date()), `${name}.txt`);
  } catch (error) {
    if (error instanceof ContactNotFoundError)
      return new Response("Not found", { status: 404 });
    throw error;
  }
}
