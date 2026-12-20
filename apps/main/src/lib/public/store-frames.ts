import { type PlateName } from "./plate-stills.ts";

export const STORE_FRAMES = [
  { id: "plan", plate: "planExam" },
  { id: "lesson", plate: "homeQuestion" },
  { id: "tutor", plate: "homeTutor" },
  { id: "speaking", plate: "callHeroCall" },
  { id: "mistakes", plate: "examNotebook" },
  { id: "exams", plate: "examMock" },
  { id: "map", plate: "mapsLibrary" },
  { id: "notes", plate: "materialNotes" },
] as const satisfies readonly { id: string; plate: PlateName }[];
