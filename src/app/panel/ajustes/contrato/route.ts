import { requireMembership } from "@/auth/session";
import { download } from "@/lib/download";
import { plainText } from "@/lib/legal-docs";
import { tenants } from "@/modules/tenancy";

/** The contract, word for word as the business accepted it. */
export async function GET() {
  const { membership } = await requireMembership();
  const text = await tenants.contractOf(membership.tenant.id);
  if (!text) return new Response("Not found", { status: 404 });
  return download(plainText(text), "contrato-guardahora.txt");
}
