import Form from "next/form";
import type { ReactNode } from "react";
import { Field } from "@/components/ui/field";

/**
 * Step 1 of booking or moving an appointment: which day (and service).
 * A GET form, so the chosen day lives in the URL and the times below are
 * rendered on the server for it.
 */
export function DayPicker({
  action,
  date,
  min,
  max,
  hidden = {},
  children,
  extraFields = 1,
}: {
  action: string;
  date: string;
  min: string;
  max: string;
  hidden?: Record<string, string>;
  /** Extra fields before the date (the service select). */
  children?: ReactNode;
  /** How many fields `children` has (1 or 2), for the columns. */
  extraFields?: 1 | 2;
}) {
  return (
    <Form
      action={action}
      className={`card grid items-end gap-4 p-5 ${
        !children
          ? "sm:grid-cols-[minmax(0,20rem)_auto] sm:justify-start"
          : extraFields === 2
            ? "sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_auto]"
            : "sm:grid-cols-2 md:grid-cols-[1fr_1fr_auto]"
      }`}
    >
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      <Field
        label="Día"
        name="fecha"
        type="date"
        defaultValue={date}
        min={min}
        max={max}
        required
      />
      <button type="submit" className="btn btn-secondary">
        Ver horas libres
      </button>
    </Form>
  );
}
