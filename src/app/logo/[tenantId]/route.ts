import { tenants } from "@/modules/tenancy";

/** Logos come from our own domain, so nobody else learns who visits. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/logo/[tenantId]">,
) {
  const { tenantId } = await params;
  const logo = await tenants.logo(tenantId);
  if (!logo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(logo.data), {
    headers: {
      "Content-Type": logo.mime,
      // The address changes with the image (?v=).
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
