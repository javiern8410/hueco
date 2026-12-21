import { env } from "./env";

export interface EmailMessage {
  to: string;
  subject: string;
  lines: string[];
  link?: { label: string; href: string };
  /** Small print, after everything else. */
  footer?: string;
  replyTo?: string;
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export function renderEmail({ lines, link, footer }: EmailMessage) {
  const text = [
    ...lines,
    ...(link ? ["", `${link.label}: ${link.href}`] : []),
    ...(footer ? ["", footer] : []),
  ].join("\n");
  const html = [
    ...lines.map((line) => `<p>${escapeHtml(line)}</p>`),
    link
      ? `<p><a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a></p>`
      : "",
    footer
      ? `<p style="font-size:12px;color:#5b6478">${escapeHtml(footer)}</p>`
      : "",
  ].join("");
  return { text, html };
}

/** Sends through Resend's HTTP API (no SDK needed). Throws if it is refused. */
export async function sendEmail(message: EmailMessage): Promise<void> {
  const config = env();
  if (!config.RESEND_API_KEY) return;
  const response = await fetch(`${config.RESEND_API_URL}/emails`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: config.EMAIL_FROM,
      to: [message.to],
      subject: message.subject,
      ...renderEmail(message),
      ...(message.replyTo ? { reply_to: message.replyTo } : {}),
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Resend answered ${response.status}`);
}
