import { type ComponentProps, type ReactNode, useId } from "react";

type FieldProps = {
  label: string;
  name: string;
  error?: string;
  hint?: ReactNode;
  className?: string;
} & (
  | ({ as?: "input" } & ComponentProps<"input">)
  | ({ as: "textarea" } & ComponentProps<"textarea">)
  | ({ as: "select"; children: ReactNode } & ComponentProps<"select">)
);

/** Label + control + hint + error, wired with ids and aria attributes. */
export function Field(props: FieldProps) {
  const { label, name, error, hint, className, ...rest } = props;
  // Unique per instance: with Cache Components, a previous page can stay
  // mounted (hidden) next to the current one, so ids from names would clash.
  const id = `field-${name}-${useId().replace(/:/g, "")}`;
  const describedBy =
    [hint ? `${id}-hint` : null, error ? `${id}-error` : null]
      .filter(Boolean)
      .join(" ") || undefined;
  const common = {
    id,
    name,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
    className: "input",
  } as const;

  let control: ReactNode;
  if (rest.as === "textarea") {
    const { as: _as, ...textarea } = rest;
    control = <textarea rows={3} {...textarea} {...common} />;
  } else if (rest.as === "select") {
    const { as: _as, children, ...select } = rest;
    control = (
      <select {...select} {...common}>
        {children}
      </select>
    );
  } else {
    const { as: _as, ...input } = rest;
    control = <input {...input} {...common} />;
  }

  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      {control}
      {hint ? (
        <p id={`${id}-hint`} className="hint mt-1">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
