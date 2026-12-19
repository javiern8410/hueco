import type { EventType } from "../domain/event-type";

const LABELS: Record<EventType["locationType"], string> = {
  in_person: "En persona",
  phone: "Por teléfono",
  video: "Videollamada",
  custom: "",
};

/** One line describing where the appointment happens, or null. */
export function describeLocation(
  eventType: Pick<EventType, "locationType" | "locationValue">,
): string | null {
  const label = LABELS[eventType.locationType];
  const value = eventType.locationValue;
  if (label && value) return `${label}: ${value}`;
  return label || value || null;
}
