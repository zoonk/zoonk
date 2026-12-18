/** What can lead a lesson's screens, or be kept out of them. */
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

export const LENS_ORDERS = ["tryFirst", "explainFirst"] as const;

export const MAX_LENS_WORLD_LENGTH = 60;
