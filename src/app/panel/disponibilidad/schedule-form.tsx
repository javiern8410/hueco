"use client";

import { useActionState, useId, useState } from "react";
import { XIcon } from "@/components/icons";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { COMMON_TIME_ZONES } from "@/lib/time-zones";
import { type ScheduleState, saveScheduleAction } from "./actions";

type Range = { start: string; end: string };
type KeyedRange = Range & { key: number };
let nextKey = 0;
const keyed = (range: Range): KeyedRange => ({ ...range, key: nextKey++ });
export type DayValue = { weekday: number; label: string; ranges: Range[] };

const initial: ScheduleState = { status: "idle" };

/**
 * The week's opening ranges. Also used for a resource's own hours, with its
 * own action, no time zone choice and the resource id in `hidden`.
 */
export function ScheduleForm({
  timeZone: initialZone,
  days: initialDays,
  action: save = saveScheduleAction,
  showTimeZone = true,
  hidden = {},
  submitLabel = "Guardar horario",
  closedLabel = "Cerrado",
}: {
  timeZone: string;
  days: DayValue[];
  action?: (state: ScheduleState, formData: FormData) => Promise<ScheduleState>;
  showTimeZone?: boolean;
  hidden?: Record<string, string>;
  submitLabel?: string;
  /** What an unticked day says: "Cerrado", or "No trabaja" for a person. */
  closedLabel?: string;
}) {
  const [state, action] = useActionState(save, initial);
  const zoneId = `timeZone-${useId().replace(/:/g, "")}`;
  const [timeZone, setTimeZone] = useState(initialZone);
  const [days, setDays] = useState(() =>
    initialDays.map((d) => ({ ...d, ranges: d.ranges.map(keyed) })),
  );
  const zones = COMMON_TIME_ZONES.some((z) => z.value === initialZone)
    ? COMMON_TIME_ZONES
    : [{ value: initialZone, label: initialZone }, ...COMMON_TIME_ZONES];

  const update = (weekday: number, ranges: KeyedRange[]) =>
    setDays((current) =>
      current.map((day) =>
        day.weekday === weekday ? { ...day, ranges } : day,
      ),
    );

  const payload = JSON.stringify({
    timeZone,
    days: days.map(({ weekday, ranges }) => ({ weekday, ranges })),
  });

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="schedule" value={payload} />
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <FormMessage status={state.status} message={state.message} />
      <div className={showTimeZone ? "card max-w-sm p-5" : "hidden"}>
        <label htmlFor={zoneId} className="label">
          Zona horaria del negocio
        </label>
        <select
          id={zoneId}
          className="input"
          value={timeZone}
          onChange={(e) => setTimeZone(e.currentTarget.value)}
        >
          {zones.map((zone) => (
            <option key={zone.value} value={zone.value}>
              {zone.label}
            </option>
          ))}
        </select>
      </div>
      <ul className="card divide-y divide-line">
        {days.map((day) => {
          const open = day.ranges.length > 0;
          return (
            <li
              key={day.weekday}
              className="flex flex-col gap-3 p-4 lg:flex-row lg:items-start lg:gap-4"
            >
              <label className="flex min-h-11 items-center gap-2 font-semibold lg:w-36">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={open}
                  onChange={(e) =>
                    update(
                      day.weekday,
                      e.currentTarget.checked
                        ? [keyed({ start: "09:00", end: "14:00" })]
                        : [],
                    )
                  }
                />
                {day.label}
              </label>
              <div className="flex flex-1 flex-col gap-2">
                {open ? (
                  day.ranges.map((range, index) => (
                    <div key={range.key} className="flex items-center gap-2">
                      <input
                        type="time"
                        aria-label={`${day.label}, tramo ${index + 1}, desde`}
                        className="input min-w-0 flex-1 lg:w-32 lg:flex-none"
                        value={range.start}
                        step={300}
                        onChange={(e) => {
                          const value = e.currentTarget.value;
                          update(
                            day.weekday,
                            day.ranges.map((r, i) =>
                              i === index ? { ...r, start: value } : r,
                            ),
                          );
                        }}
                      />
                      <span aria-hidden="true">–</span>
                      <input
                        type="time"
                        aria-label={`${day.label}, tramo ${index + 1}, hasta`}
                        className="input min-w-0 flex-1 lg:w-32 lg:flex-none"
                        value={range.end}
                        step={300}
                        onChange={(e) => {
                          const value = e.currentTarget.value;
                          update(
                            day.weekday,
                            day.ranges.map((r, i) =>
                              i === index ? { ...r, end: value } : r,
                            ),
                          );
                        }}
                      />
                      <button
                        type="button"
                        className="btn btn-secondary shrink-0 px-3"
                        aria-label={`Quitar tramo ${index + 1} del ${day.label}`}
                        onClick={() =>
                          update(
                            day.weekday,
                            day.ranges.filter((_, i) => i !== index),
                          )
                        }
                      >
                        <XIcon className="size-4" />
                        <span className="hidden sm:inline">Quitar</span>
                      </button>
                    </div>
                  ))
                ) : (
                  <p className="text-ink-soft lg:pt-2.5">{closedLabel}</p>
                )}
                {open ? (
                  <button
                    type="button"
                    className="inline-flex min-h-9 items-center self-start text-sm font-semibold text-brand-700 hover:underline"
                    onClick={() => {
                      const last = day.ranges.at(-1);
                      update(day.weekday, [
                        ...day.ranges,
                        keyed({
                          start: last ? "16:00" : "09:00",
                          end: last ? "19:00" : "14:00",
                        }),
                      ]);
                    }}
                  >
                    + Añadir tramo
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      <SubmitButton>{submitLabel}</SubmitButton>
    </form>
  );
}
