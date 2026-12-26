import { randomUUID } from "node:crypto";
import { type CapabilityCase } from "./capability-cases";
import { type WorldPlace } from "./school-world";

const TEACHES = ["coordinator", "homeroom", "mathTeacher", "principal", "substitute"] as const;
const LEADS = ["coordinator", "principal", "townOffice"] as const;

const inSchool = ({ schoolId }: WorldPlace) => ({ schoolId });
const lesson = () => ({ lessonId: randomUUID(), version: 1 });

const inLesson = (place: WorldPlace) => ({ ...inSchool(place), ...lesson(), runId: randomUUID() });

/** Whoever teaches there takes their own courses, and nobody is told about anyone else's lesson. */
const own = { can: TEACHES, canElsewhere: TEACHES };

export const TRAINING_CASES: Partial<Record<string, CapabilityCase>> = {
  answerTraining: {
    ...own,
    input: (place) => ({
      ...inSchool(place),
      answer: { kind: "check", optionId: "likely" },
      attemptId: randomUUID(),
      durationMs: 8000,
      runId: randomUUID(),
      stepId: randomUUID(),
    }),
  },
  finishTraining: { ...own, input: (place) => ({ ...inLesson(place), courseId: randomUUID() }) },
  keepTrainingClock: {
    ...own,
    input: (place) => ({
      ...inSchool(place),
      clock: { clockId: randomUUID(), runId: randomUUID(), sequence: 1, state: "paused" },
    }),
  },
  keepTrainingPlace: {
    ...own,
    input: (place) => ({
      ...inLesson(place),
      place: {
        atMap: false,
        examples: [],
        guesses: [],
        missing: [],
        samples: [],
        stepId: randomUUID(),
      },
    }),
  },
  listTrainingHours: {
    can: LEADS,
    canElsewhere: LEADS,
    input: inSchool,
    shows: ({ schoolId }) => schoolId,
  },
  seeTraining: { ...own, input: inSchool },
  seeTrainingLesson: {
    ...own,
    input: (place) => ({ ...inSchool(place), ...lesson(), courseId: randomUUID() }),
  },
  seeTrainingStart: { ...own, input: ({ schoolId }) => ({ runId: randomUUID(), schoolId }) },
  startTraining: {
    ...own,
    input: (place) => ({ ...inSchool(place), ...lesson(), courseId: randomUUID() }),
  },
};
