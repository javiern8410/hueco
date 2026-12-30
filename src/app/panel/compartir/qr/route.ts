import QRCode from "qrcode";
import { requireMembership } from "@/auth/session";
import { env } from "@/lib/env";

/** The QR code of the business's booking page, as a PNG to print. */
export async function GET() {
  const { membership } = await requireMembership();
  const { slug } = membership.tenant;
  const url = `${env().NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/${slug}`;
  const png = await QRCode.toBuffer(url, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 1200,
  });
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `attachment; filename="qr-${slug}.png"`,
      "Cache-Control": "private, no-store",
    },
  });
}
