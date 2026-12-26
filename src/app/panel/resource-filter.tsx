"use client";

import Form from "next/form";
import { useId } from "react";

/** Filters the booking lists by chair as soon as one is picked. */
export function ResourceFilter({
  scope,
  current,
  options,
}: {
  /** The tab shown, kept when filtering ("upcoming" is the default). */
  scope: string;
  current: string;
  options: { id: string; name: string; active: boolean }[];
}) {
  const id = `filter-resource-${useId().replace(/:/g, "")}`;
  return (
    <Form
      action="/panel"
      className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1"
      aria-label="Filtrar por puesto"
    >
      {scope !== "upcoming" ? (
        <input type="hidden" name="ver" value={scope} />
      ) : null}
      <label className="label mb-0" htmlFor={id}>
        Puesto
      </label>
      <select
        id={id}
        name="puesto"
        defaultValue={current}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
        className="input w-auto min-w-48"
      >
        <option value="">Todos</option>
        {options.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
            {r.active ? "" : " (de baja)"}
          </option>
        ))}
      </select>
      {/* Without JavaScript the list is filtered with a button. */}
      <noscript>
        <button type="submit" className="btn btn-secondary">
          Ver
        </button>
      </noscript>
    </Form>
  );
}
