"use client";

import { useEffect, useState } from "react";
import { CopyIcon, ShareIcon } from "@/components/icons";

/** Copies a text and says so for two seconds. */
export function CopyButton({
  text,
  label,
  className = "btn btn-secondary gap-2",
}: {
  text: string;
  label: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          // No clipboard (old browser or not allowed): the text is on screen to select.
        }
      }}
    >
      <CopyIcon className="size-4" />
      <span aria-live="polite">{copied ? "Copiado" : label}</span>
    </button>
  );
}

/** The phone's own share sheet; only where the browser has one. */
export function NativeShareButton({
  title,
  text,
  url,
}: {
  title: string;
  text: string;
  url: string;
}) {
  const [can, setCan] = useState(false);
  useEffect(() => setCan(typeof navigator.share === "function"), []);
  if (!can) return null;
  return (
    <button
      type="button"
      className="btn btn-primary gap-2"
      onClick={() => navigator.share({ title, text, url }).catch(() => {})}
    >
      <ShareIcon className="size-4" />
      Compartir
    </button>
  );
}

export function PrintButton() {
  return (
    <button
      type="button"
      className="btn btn-secondary"
      onClick={() => window.print()}
    >
      Imprimir cartel
    </button>
  );
}
