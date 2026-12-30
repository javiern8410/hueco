import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  buttonSnippet,
  embedSnippet,
  shareMessage,
  whatsappHref,
} from "./share";

const target = {
  name: 'Peluquería "La Rubia" & Co <3',
  brandColor: "#F7C948",
  url: "https://guardahora.es/la-rubia",
};

describe("share", () => {
  it("writes the WhatsApp message with the link", () => {
    expect(shareMessage(target)).toContain(target.url);
    const href = new URL(whatsappHref(target));
    expect(href.origin).toBe("https://wa.me");
    expect(href.searchParams.get("text")).toBe(shareMessage(target));
  });

  it("escapes the business name in the HTML it hands out", () => {
    const html = embedSnippet(target);
    expect(html).toContain(
      'title="Reservar cita en Peluquería &quot;La Rubia&quot; &amp; Co &lt;3"',
    );
    expect(html).not.toContain('"La Rubia"');
  });

  it("uses the business color and a readable text color on the button", () => {
    const html = buttonSnippet(target);
    expect(html).toContain("background:#F7C948");
    expect(html).toContain("color:#111827");
    expect(html).toContain('href="https://guardahora.es/la-rubia"');
  });
});
