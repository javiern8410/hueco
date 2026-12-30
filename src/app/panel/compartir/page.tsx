import type { Metadata } from "next";
import QRCode from "qrcode";
import { requireMembership } from "@/auth/session";
import { ChatIcon, CodeIcon, LinkIcon, QrIcon } from "@/components/icons";
import { env } from "@/lib/env";
import {
  buttonSnippet,
  embedSnippet,
  shareMessage,
  whatsappHref,
} from "@/lib/share";
import { textOnBrand } from "@/modules/tenancy";
import { PageHeader } from "../page-header";
import { CopyButton, NativeShareButton, PrintButton } from "./share-buttons";

export const metadata: Metadata = { title: "Compartir tu página" };

function Section({
  icon,
  tone,
  title,
  children,
  className = "",
}: {
  icon: React.ReactNode;
  tone: string;
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`card p-5 md:p-6 ${className}`}>
      <h2 className="mb-4 flex items-center gap-3 text-xl">
        <span className={`grid size-10 place-items-center rounded-xl ${tone}`}>
          {icon}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Snippet({ code, label }: { code: string; label: string }) {
  return (
    <div className="space-y-2">
      <pre className="max-h-40 overflow-auto rounded-xl bg-canvas p-3 text-xs break-all whitespace-pre-wrap ring-1 ring-line">
        <code>{code}</code>
      </pre>
      <CopyButton
        text={code}
        label={label}
        className="btn btn-secondary btn-sm gap-2"
      />
    </div>
  );
}

export default async function SharePage() {
  const { membership } = await requireMembership();
  const t = membership.tenant;
  const url = `${env().NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/${t.slug}`;
  const target = { name: t.name, brandColor: t.brandColor, url };
  const message = shareMessage(target);
  // Our own URL, so the SVG holds nothing a visitor wrote.
  const qr = await QRCode.toString(url, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 1,
  });

  return (
    <>
      <PageHeader
        title="Compartir tu página"
        description="Casi todos tus clientes reservarán desde el móvil, con un enlace. Ponlo donde ya te encuentran."
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Section
          icon={<LinkIcon className="size-5" />}
          tone="bg-brand-100 text-brand-700"
          title="Tu enlace"
          className="lg:col-span-2"
        >
          <p className="rounded-xl bg-canvas px-4 py-3 font-display text-lg font-bold break-all ring-1 ring-line md:text-xl">
            {url}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <NativeShareButton title={t.name} text={message} url={url} />
            <CopyButton text={url} label="Copiar enlace" />
            <a
              href={`/${t.slug}`}
              target="_blank"
              className="btn btn-secondary"
              rel="noopener"
            >
              Ver mi página
            </a>
          </div>
          <ul className="mt-4 grid gap-2 text-sm text-ink-soft md:grid-cols-3">
            <li>
              <strong className="text-ink">Instagram:</strong> en «Editar
              perfil», añádelo en «Enlaces».
            </li>
            <li>
              <strong className="text-ink">WhatsApp Business:</strong> en el
              perfil, en «Sitio web».
            </li>
            <li>
              <strong className="text-ink">Google:</strong> en tu perfil de
              empresa, como enlace de citas.
            </li>
          </ul>
        </Section>

        <Section
          icon={<ChatIcon className="size-5" />}
          tone="bg-mint-100 text-mint-700"
          title="Mensaje para tus clientes"
        >
          <p className="rounded-2xl rounded-tl-sm bg-mint-100 p-4 text-ink">
            {message}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <a
              href={whatsappHref(target)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary gap-2"
            >
              <ChatIcon className="size-4" />
              Enviar por WhatsApp
            </a>
            <CopyButton text={message} label="Copiar mensaje" />
          </div>
          <p className="hint mt-3">
            WhatsApp se abre con el mensaje escrito y tú eliges a quién se lo
            mandas.
          </p>
        </Section>

        <Section
          icon={<QrIcon className="size-5" />}
          tone="bg-sun-100 text-sun-700"
          title="Código QR"
        >
          <div className="print-area flex flex-col items-center gap-3 text-center">
            <p className="print-only font-display text-4xl font-bold">
              {t.name}
            </p>
            <div
              role="img"
              aria-label={`Código QR de ${url}`}
              className="w-44 rounded-2xl bg-white p-2 ring-1 ring-line print:w-[10cm] [&_svg]:h-auto [&_svg]:w-full"
              // biome-ignore lint/security/noDangerouslySetInnerHtml: SVG made here from our own URL.
              dangerouslySetInnerHTML={{ __html: qr }}
            />
            <p className="print-only font-display text-3xl font-bold">
              Reserva tu cita
            </p>
            <p className="print-only text-xl">
              Apunta la cámara del móvil o entra en
            </p>
            <p className="print-only text-xl font-semibold">{url}</p>
          </div>
          <p className="hint mt-3 text-center">
            Para el mostrador, el escaparate o tus tarjetas.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <a href="/panel/compartir/qr" className="btn btn-primary" download>
              Descargar QR
            </a>
            <PrintButton />
          </div>
        </Section>

        <Section
          icon={<CodeIcon className="size-5" />}
          tone="bg-grape-100 text-grape-700"
          title="En tu web"
          className="lg:col-span-2"
        >
          <p className="mb-4 text-ink-soft">
            Copia el código y pégalo en tu web (en WordPress, Wix o Squarespace,
            en un bloque de «HTML» o «Insertar código»), o pásaselo a quien te
            la lleve.
          </p>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-3">
              <h3 className="font-semibold">Un botón «Reservar cita»</h3>
              <div className="flex min-h-16 items-center rounded-xl border border-dashed border-line p-3">
                <span
                  className="inline-block rounded-full px-6 py-3.5 font-semibold"
                  style={{
                    background: t.brandColor,
                    color: textOnBrand(t.brandColor),
                  }}
                >
                  Reservar cita
                </span>
              </div>
              <Snippet
                code={buttonSnippet(target)}
                label="Copiar código del botón"
              />
            </div>
            <div className="space-y-3">
              <h3 className="font-semibold">Tu página dentro de tu web</h3>
              <p className="text-sm text-ink-soft">
                Tus clientes eligen y reservan sin salir de tu web.
              </p>
              <Snippet
                code={embedSnippet(target)}
                label="Copiar código para insertar"
              />
            </div>
          </div>
        </Section>
      </div>
    </>
  );
}
