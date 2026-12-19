import { useId } from "react";

export interface SlotOption {
  /** ISO instant sent to the server. */
  value: string;
  /** "09:30", in the business's time zone. */
  label: string;
}

/** Free times of a day as a grid of radio buttons, one tap each. */
export function SlotRadios({
  slots,
  defaultValue,
  error,
}: {
  slots: SlotOption[];
  defaultValue?: string;
  error?: string;
}) {
  const errorId = `slots-error-${useId().replace(/:/g, "")}`;
  if (slots.length === 0) {
    return (
      <p className="rounded-lg bg-canvas px-3 py-2 text-sm text-ink-soft">
        No quedan horas libres ese día dentro de tu horario. Prueba con otro
        día.
      </p>
    );
  }
  return (
    <div>
      <div
        role="radiogroup"
        aria-label="Hora"
        aria-describedby={error ? errorId : undefined}
        className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6"
      >
        {slots.map((slot) => (
          <label
            key={slot.value}
            className="btn btn-secondary btn-sm cursor-pointer tabular-nums has-checked:border-brand-700 has-checked:bg-brand-700 has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
          >
            <input
              type="radio"
              name="start"
              value={slot.value}
              defaultChecked={slot.value === defaultValue}
              className="sr-only"
            />
            {slot.label}
          </label>
        ))}
      </div>
      {error ? (
        <p id={errorId} className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
