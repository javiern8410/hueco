"use client";

import { useSyncExternalStore } from "react";
import { MoonIcon, SunIcon } from "@/components/icons";
import { THEME_KEY, type Theme } from "@/lib/theme";

const CHANGE = "guardahora-theme-change";

function current(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  window.dispatchEvent(new Event(CHANGE));
}

function subscribe(onChange: () => void) {
  // Until the visitor picks one, follow the system setting live.
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onSystem = () => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(THEME_KEY);
    } catch {}
    if (saved !== "light" && saved !== "dark") {
      apply(media.matches ? "dark" : "light");
    }
  };
  media.addEventListener("change", onSystem);
  window.addEventListener(CHANGE, onChange);
  // Another tab changed the choice.
  const onStorage = (e: StorageEvent) => {
    if (
      e.key === THEME_KEY &&
      (e.newValue === "light" || e.newValue === "dark")
    ) {
      apply(e.newValue);
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    media.removeEventListener("change", onSystem);
    window.removeEventListener(CHANGE, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Light/dark switch. `withLabel` shows the words next to it (panel sidebar);
 * without it, a round icon button (headers).
 */
export function ThemeToggle({
  withLabel = false,
  className = "",
}: {
  withLabel?: boolean;
  className?: string;
}) {
  const theme = useSyncExternalStore(subscribe, current, () => null);
  const dark = theme === "dark";

  function toggle() {
    const next: Theme = current() === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {}
    apply(next);
  }

  const knob = (
    <span
      aria-hidden="true"
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
        dark ? "bg-primary" : "bg-surface ring-1 ring-ink-soft/70 ring-inset"
      }`}
    >
      <span
        className={`grid size-5 place-items-center rounded-full bg-surface text-ink shadow-sm ring-1 ring-ink-soft/40 transition-transform ${
          dark ? "translate-x-[1.375rem]" : "translate-x-0.5"
        }`}
      >
        {dark ? (
          <MoonIcon className="size-3.5" />
        ) : (
          <SunIcon className="size-3.5" />
        )}
      </span>
    </span>
  );

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label={withLabel ? undefined : "Modo oscuro"}
      onClick={toggle}
      // Hidden until the theme is known, so it never shows the wrong position.
      style={theme === null ? { visibility: "hidden" } : undefined}
      className={`inline-flex min-h-11 cursor-pointer items-center gap-3 rounded-full text-sm font-medium text-ink-soft hover:text-ink ${
        withLabel ? "" : "justify-center px-1"
      } ${className}`}
    >
      {knob}
      {withLabel ? <span>Modo oscuro</span> : null}
    </button>
  );
}
