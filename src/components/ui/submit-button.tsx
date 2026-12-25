"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

/** Submit button that shows progress while its own form is being sent. */
export function SubmitButton({
  children,
  pendingLabel,
  className = "btn btn-primary",
  disabled = false,
  "aria-label": ariaLabel,
}: {
  children: ReactNode;
  pendingLabel?: string;
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      disabled={pending || disabled}
      aria-busy={pending}
      aria-label={ariaLabel}
    >
      {pending ? (pendingLabel ?? "Guardando…") : children}
    </button>
  );
}
