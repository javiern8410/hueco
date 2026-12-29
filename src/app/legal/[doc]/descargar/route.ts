import { download } from "@/lib/download";
import { isLegalDoc, legalText, plainText } from "@/lib/legal-docs";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/legal/[doc]/descargar">,
) {
  const { doc } = await params;
  if (!isLegalDoc(doc)) return new Response("Not found", { status: 404 });
  return download(plainText(legalText(doc)), `guardahora-${doc}.txt`);
}
