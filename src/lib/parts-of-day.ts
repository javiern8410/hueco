import { zonedParts } from "@/modules/scheduling";

const PARTS = [
  { label: "Mañana", until: 14 * 60 },
  { label: "Tarde", until: 21 * 60 },
  { label: "Noche", until: 24 * 60 },
] as const;

/** Free times grouped as people say them: morning (before 14:00), afternoon (to 21:00), evening. */
export function partsOfDay(slots: Date[], timeZone: string) {
  return PARTS.map((part, i) => ({
    label: part.label,
    slots: slots.filter((slot) => {
      const minutes = zonedParts(slot, timeZone).minutes;
      return minutes < part.until && (i === 0 || minutes >= PARTS[i - 1].until);
    }),
  })).filter((part) => part.slots.length > 0);
}
