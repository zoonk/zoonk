import { type PlaceFile } from "../place-file-schema";

/** What any state's schools write for a day, whatever else its own law counts apart. */
export const US_CODES = {
  excused: {
    key: "excused",
    label: { en: "Excused", es: "Falta justificada" },
    meaning: "excused",
    short: "E",
  },
  notExpected: {
    key: "not-expected",
    label: { en: "Not expected", es: "No le tocaba venir" },
    meaning: "not-expected",
    short: "N",
  },
  tardy: { key: "tardy", label: { en: "Tardy", es: "Llegó tarde" }, meaning: "late", short: "T" },
  unexcused: {
    key: "unexcused",
    label: { en: "Absent", es: "Falta" },
    meaning: "unexcused",
    short: "A",
  },
} as const satisfies Record<string, NonNullable<PlaceFile["attendance"]>["codes"][number]>;
