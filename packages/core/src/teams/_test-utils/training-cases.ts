import { randomUUID } from "node:crypto";
import { type CapabilityCase } from "./capability-cases";

const RUN = ["maya", "victor"] as const;
const WRITE = [...RUN, "writer"] as const;

/** For whoever writes the company's courses. */
export const TRAINING_CASES: Partial<Record<string, CapabilityCase>> = {
  addPoints: {
    can: WRITE,
    input: ({ refunds }) => ({ pointIds: [refunds.pointId], trainingId: refunds.trainingId }),
  },
  answerCourseQuestion: {
    can: WRITE,
    input: ({ refunds }) => ({
      answer: "We do",
      questionId: refunds.questionId,
      trainingId: refunds.trainingId,
    }),
  },
  approveEdition: {
    can: WRITE,
    input: ({ refunds: { editionId, trainingId } }) => ({ editionId, trainingId }),
  },
  approveTraining: { can: WRITE, input: ({ refunds: { trainingId } }) => ({ trainingId }) },
  changeTraining: {
    can: WRITE,
    input: ({ refunds: { trainingId } }) => ({ isOpen: false, trainingId }),
  },
  listPoints: { can: WRITE, input: ({ refunds: { trainingId } }) => ({ trainingId }) },
  listTrainings: { can: WRITE, input: () => ({}) },
  markLessonRead: {
    can: WRITE,
    input: ({ refunds: { lessonId, trainingId } }) => ({ lessonId, trainingId }),
  },
  // A law's, which nobody retires here, so the others still find theirs.
  retireTraining: { can: RUN, input: ({ lawTrainingId }) => ({ trainingId: lawTrainingId }) },
  seeTraining: { can: WRITE, input: ({ refunds: { trainingId } }) => ({ trainingId }) },
  settlePoints: {
    can: WRITE,
    input: ({ refunds }) => ({
      as: "open",
      pointIds: [refunds.pointId],
      trainingId: refunds.trainingId,
    }),
  },
  startBlankCourse: {
    can: WRITE,
    input: () => ({ requestId: randomUUID(), title: "Close the shop" }),
  },
  startCourse: {
    can: WRITE,
    input: () => ({ requestId: randomUUID(), title: "Refunds", words: "give refunds" }),
  },
};
