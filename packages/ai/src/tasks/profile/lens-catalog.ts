export const LENS_FORMS = [
  "diagram",
  "explorable",
  "table",
  "chart",
  "timeline",
  "workedSteps",
  "code",
  "scene",
] as const;

export type LensForm = (typeof LENS_FORMS)[number];

/** The forms the app can draw with the lessons' own components. */
export const DRAWN_FORMS = [
  "diagram",
  "explorable",
  "chart",
  "timeline",
  "code",
] as const satisfies readonly LensForm[];

export const LENS_ORDERS = ["tryFirst", "explainFirst"] as const;

export const MAX_LENS_WORLD_LENGTH = 60;
