// Domain: pure TypeScript. What was done to the business as a whole: kept
// apart from each card's log, which goes with the card when it is erased.

import type { Actor } from "./activity";

export type BusinessAction =
  | "client_erased"
  | "clients_erased_by_retention"
  | "clients_exported"
  | "business_exported";

export interface BusinessActivityEntry {
  readonly id: string;
  readonly tenantId: string;
  /** Null: done by the daily clean-up. */
  readonly actor: Actor | null;
  readonly action: BusinessAction;
  /** Never a client's personal data: this log outlives their card. */
  readonly detail: string | null;
  readonly createdAt: Date;
}

export const BUSINESS_ACTIVITY_LABELS: Record<BusinessAction, string> = {
  client_erased: "Eliminó la ficha de un cliente",
  clients_erased_by_retention: "Fichas eliminadas por el plazo de conservación",
  clients_exported: "Exportó la lista de clientes (CSV)",
  business_exported: "Exportó todos los datos del negocio",
};

/** Kept three years, like blocked data (LOPDGDD art. 32), then deleted. */
export const BUSINESS_ACTIVITY_YEARS = 3;
