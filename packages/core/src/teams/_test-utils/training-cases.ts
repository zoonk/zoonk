import { randomUUID } from "node:crypto";
import { type CapabilityCase } from "./capability-cases";

const RUN = ["maya", "victor"] as const;
const WRITE = [...RUN, "writer"] as const;

/** For whoever writes the company's courses. */
export const TRAINING_CASES: Partial<Record<string, CapabilityCase>> = {
  addPoints: {
    can: WRITE,
    input: ({ draft }) => ({ pointIds: [draft.pointId], trainingId: draft.trainingId }),
  },
  answerCourseQuestion: {
    can: WRITE,
    input: ({ draft }) => ({
      answer: "We do",
      questionId: draft.questionId,
      trainingId: draft.trainingId,
    }),
  },
  approveEdition: {
    can: WRITE,
    input: ({ draft: { editionId, trainingId } }) => ({ editionId, trainingId }),
  },
  approveTraining: { can: WRITE, input: ({ draft: { trainingId } }) => ({ trainingId }) },
  changeTraining: {
    can: WRITE,
    input: ({ draft: { trainingId } }) => ({ isOpen: false, trainingId }),
  },
  listPoints: { can: WRITE, input: ({ draft: { trainingId } }) => ({ trainingId }) },
  listTrainings: { can: WRITE, input: () => ({}) },
  markLessonRead: {
    can: WRITE,
    input: ({ draft: { lessonId, trainingId } }) => ({ lessonId, trainingId }),
  },
  // A law's, which nobody retires here, so the others still find theirs.
  retireTraining: { can: RUN, input: ({ draft }) => ({ trainingId: draft.lawTrainingId }) },
  seeTraining: { can: WRITE, input: ({ draft: { trainingId } }) => ({ trainingId }) },
  settlePoints: {
    can: WRITE,
    input: ({ draft }) => ({ as: "open", pointIds: [draft.pointId], trainingId: draft.trainingId }),
  },
  startBlankCourse: {
    can: WRITE,
    input: () => ({ requestId: randomUUID(), title: "Close the shop" }),
  },
  startCourse: {
    can: WRITE,
    input: () => ({ requestId: randomUUID(), title: "Refunds", words: "give refunds" }),
  },
  // One that isn't the library's, which whoever may take one hears.
  takeLibraryCourse: {
    can: WRITE,
    input: ({ draft: { courseId } }) => ({
      chapterIds: [randomUUID()],
      courseId,
      title: "Excel for everyday work",
    }),
  },
};
