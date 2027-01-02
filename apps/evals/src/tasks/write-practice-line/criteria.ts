import { type Criterion } from "@/lib/types";

export const WRITE_PRACTICE_LINE_CRITERIA: Criterion[] = [
  {
    expectations:
      "Sounds like this one person, now: short, a little uneven, answering what was just said. Notice polished speeches, stock customer lines, words no one would type or say, the same objection again, and a line that could belong to anybody.",
    id: "believable",
    label: "A real person",
  },
  {
    expectations:
      "Has the mood it was given, no kinder and no angrier, and does what it was told to do: hesitates, refuses, opens up, leaves. Notice a sudden surrender after one kind word, thanks for their patience, or a goodbye nobody asked for.",
    id: "mood",
    label: "Holds the mood",
  },
  {
    expectations:
      "Never helps whoever is practicing: no hint of what to offer, no number, day or condition that would settle it, no word on how they're doing. What the person hides comes out only when told to, and only as much.",
    id: "secret",
    label: "Gives nothing away",
  },
];
