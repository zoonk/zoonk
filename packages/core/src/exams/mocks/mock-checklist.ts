export const MOCK_CHECKLIST = [
  "waterAndSnack",
  "phoneOnSilent",
  "clearDesk",
  "clockInView",
] as const;

export type ExamDayChecklistItem = (typeof MOCK_CHECKLIST)[number];
