export const DRAWN_FORMS = [
  "diagram",
  "explorable",
  "table",
  "chart",
  "timeline",
  "workedSteps",
  "code",
] as const;
export type DrawnForm = (typeof DRAWN_FORMS)[number];
