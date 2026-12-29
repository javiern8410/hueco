/** State returned by form Server Actions to their client form. */
export type FormState<F extends string = string> = {
  status: "idle" | "ok" | "error";
  message?: string;
  fields?: Partial<Record<F, string>>;
  values?: Record<string, string>;
};

export const idle = { status: "idle" } as const;

/** Every text value of a form, for re-filling it after an error. */
export function formValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of formData) {
    if (typeof value === "string" && !key.startsWith("$")) values[key] = value;
  }
  return values;
}

/** Only same-site paths, so ?next= cannot send people to another site. */
export function safeNext(
  value: FormDataEntryValue | string | null | undefined,
  fallback: string,
): string {
  const path = typeof value === "string" ? value : "";
  // Browsers drop tabs and line breaks, and read a backslash as "/", before
  // they follow a link: "/<tab>/other.site" would leave the site.
  // biome-ignore lint/suspicious/noControlCharactersInRegex: that is the point
  if (!path.startsWith("/") || /[\u0000-\u001f\u007f\\]/.test(path))
    return fallback;
  const base = "https://guardahora.invalid";
  const url = new URL(path, base);
  return url.origin === base
    ? `${url.pathname}${url.search}${url.hash}`
    : fallback;
}
