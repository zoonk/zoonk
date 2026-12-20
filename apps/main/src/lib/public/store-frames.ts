import { type PlateName } from "./plate-stills.ts";

export const STORE_FRAMES = [
  { id: "plan", plate: "planExam" },
  { id: "lesson", plate: "mistakeHeroAnswered" },
  { id: "tutor", plate: "homeTutor" },
  { id: "speaking", plate: "callHeroFeedback" },
  { id: "mistakes", plate: "examNotebook" },
  { id: "exams", plate: "examMock" },
  { id: "map", plate: "mapsLibrary" },
  { id: "notes", plate: "materialNotes" },
] as const satisfies readonly { id: string; plate: PlateName }[];
