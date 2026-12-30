import { textOnBrand } from "@/modules/tenancy";

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

export type ShareTarget = { name: string; brandColor: string; url: string };

/** The message a business sends to its clients, by WhatsApp or anywhere else. */
export const shareMessage = ({ name, url }: ShareTarget) =>
  `Ya puedes pedir tu cita en ${name} desde aquí, cuando quieras: ${url}`;

/** Opens WhatsApp with the message written; the business picks the chat. */
export const whatsappHref = (target: ShareTarget) =>
  `https://wa.me/?text=${encodeURIComponent(shareMessage(target))}`;

/** HTML for a link button in the business color, for any website builder. */
export const buttonSnippet = ({ brandColor, url }: ShareTarget) =>
  `<a href="${escapeHtml(url)}" target="_blank" rel="noopener" style="display:inline-block;padding:14px 24px;border-radius:999px;background:${brandColor};color:${textOnBrand(brandColor)};font:600 16px/1.2 system-ui,sans-serif;text-decoration:none">Reservar cita</a>`;

/** HTML that puts the booking page inside another website. */
export const embedSnippet = ({ name, url }: ShareTarget) =>
  `<iframe src="${escapeHtml(url)}" title="${escapeHtml(`Reservar cita en ${name}`)}" loading="lazy" style="width:100%;min-height:860px;border:0;border-radius:16px"></iframe>`;
