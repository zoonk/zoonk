import { EMPTY_BLUEPRINT_CONTENT } from "../../library/exams/empty-blueprint-content";

export function examEdition(date: string) {
  return {
    ...EMPTY_BLUEPRINT_CONTENT.edition,
    dates: [
      {
        citation: { passage: "Exam day", sourceId: "notice" },
        date,
        kind: "exam",
        label: "Exam",
        startTime: null,
      },
    ],
    timeZone: "UTC",
    year: 2020,
  };
}
