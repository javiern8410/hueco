// Colour of each chair or professional: the accents in the order of
// docs/diseno.md for lists with no meaning of their own. Same order in every
// screen, so a resource keeps its colour.
const TONES = [
  "bg-mint-100 text-mint-700",
  "bg-rose-100 text-rose-700",
  "bg-grape-100 text-grape-700",
  "bg-sun-100 text-sun-700",
  "bg-brand-100 text-brand-700",
  "bg-peach-100 text-peach-800",
];

export const resourceTone = (index: number) => TONES[index % TONES.length];

/** "Lucía Martín" → "LM"; "Sillón 2" → "S2". */
export const resourceInitials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0]?.toUpperCase() ?? "")
    .join("");
