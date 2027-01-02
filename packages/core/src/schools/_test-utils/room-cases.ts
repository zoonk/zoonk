import { randomUUID } from "node:crypto";
import { type CapabilityCase } from "./capability-cases";

const LEADS = ["coordinator", "principal"] as const;
/** What's math's names its own teacher, so whoever has the rest of the class isn't here (teaching.test.ts). */
const ASKS = [...LEADS, "mathTeacher", "substitute"] as const;

/** Asking the whole room, and what's on its board. Each send is refused only for its made-up questions. */
export const ROOM_CASES: Partial<Record<string, CapabilityCase>> = {
  openBoard: {
    can: ASKS,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({ classSubjectId }),
  },
  saveRoom: {
    can: ASKS,
    canElsewhere: LEADS,
    input: ({ classSubjectId, enrollmentId }) => ({
      asked: [
        {
          answers: [
            { at: "2026-09-08T15:00:00Z", choice: 0, enrollmentId, id: randomUUID(), via: "card" },
          ],
          hands: null,
          questionId: randomUUID(),
        },
      ],
      by: randomUUID(),
      classSubjectId,
      day: "2026-09-08",
      roomId: randomUUID(),
      sealed: "made up",
      teams: [],
    }),
  },
  seeBoardLesson: {
    can: ASKS,
    canElsewhere: LEADS,
    input: ({ classSubjectId, given: { lessonId } }) => ({ classSubjectId, lessonId }),
  },
  seeRoom: {
    can: [...ASKS, "homeroom"],
    canElsewhere: LEADS,
    input: ({ classId }) => ({ classId }),
  },
  showOnBoard: {
    can: ASKS,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({
      answered: 0,
      classSubjectId,
      of: 2,
      shown: { kind: "nothing" },
      turn: 1,
    }),
  },
};
