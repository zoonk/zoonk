import { randomUUID } from "node:crypto";
import { type CapabilityCase } from "./capability-cases";

/** A student's own, and nobody else's: not a teacher, a parent or the principal. */
const OWN = { can: ["student"], canElsewhere: [] } as const;

/** What's math's names its own teacher, so whoever has the rest of the class isn't here (teaching.test.ts). */
const GIVES = ["coordinator", "mathTeacher", "principal"] as const;
const LEADS = ["coordinator", "principal"] as const;

/** Writing and reading aloud, asked about the world's lesson, which refuses what isn't for one. */
export const WRITING_CASES: Partial<Record<string, CapabilityCase>> = {
  finishReading: {
    ...OWN,
    input: ({ given: { workId } }) => ({ attemptId: randomUUID(), workId }),
  },
  heardInPerson: {
    can: GIVES,
    canElsewhere: LEADS,
    input: ({ enrollmentId, given: { assignmentId } }) => ({ assignmentId, enrollmentId }),
  },
  saveStage: {
    can: GIVES,
    canElsewhere: LEADS,
    // Refused, since nobody in the world is as young as 7.
    input: ({ classSubjectId, enrollmentId }) => ({
      classSubjectId,
      enrollmentId,
      stageKey: "syllabic",
    }),
  },
  seeClassReading: {
    can: [...GIVES, "substitute"],
    canElsewhere: LEADS,
    input: ({ given: { assignmentId } }) => ({ assignmentId }),
  },
  seeClassStages: {
    can: [...GIVES, "homeroom", "substitute"],
    canElsewhere: LEADS,
    input: ({ classId }) => ({ classId }),
  },
  seeClassWriting: {
    can: [...GIVES, "substitute"],
    canElsewhere: LEADS,
    input: ({ given: { assignmentId } }) => ({ assignmentId }),
  },
  seePhotoToRead: { ...OWN, input: ({ given: { workId } }) => ({ name: "page.webp", workId }) },
  seeReadAloud: { ...OWN, input: ({ given: { assignmentId } }) => ({ assignmentId }) },
  seeReadingPlace: { ...OWN, input: ({ given: { workId } }) => ({ workId }) },
  seeRubrics: {
    can: GIVES,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({ classSubjectId }),
  },
  seeShownWriting: {
    can: ["mother", "motherByPhone"],
    canElsewhere: [],
    input: ({ personId }) => ({ personId }),
  },
  seeWritingRoad: {
    can: [...GIVES, "homeroom", "substitute"],
    canElsewhere: LEADS,
    input: ({ personId }) => ({ personId }),
  },
  setStagePhoto: {
    can: GIVES,
    canElsewhere: LEADS,
    input: ({ classSubjectId, enrollmentId }) => ({ classSubjectId, ending: "webp", enrollmentId }),
  },
  showStages: {
    can: GIVES,
    canElsewhere: LEADS,
    input: ({ classSubjectId, given: { workId } }) => ({
      classSubjectId,
      isShown: true,
      workIds: [workId],
    }),
  },
  startReading: { ...OWN, input: ({ given: { assignmentId } }) => ({ assignmentId }) },
};
