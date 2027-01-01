import { randomUUID } from "node:crypto";
import { type CapabilityCase } from "./capability-cases";

const LEADS = ["coordinator", "principal"] as const;
/** What's math's names its own teacher, so whoever has the rest of the class isn't here (teaching.test.ts). */
const GIVES = [...LEADS, "mathTeacher"] as const;
/** Whoever gives work in a class reaches it, and hears which of its subjects isn't theirs. */
const GIVES_IN_CLASS = [...GIVES, "homeroom"] as const;
const SEES_CLASS = [...GIVES_IN_CLASS, "counselor", "substitute"] as const;
const SEES_STUDENT = [...SEES_CLASS, "helper"] as const;

/** A path somebody is given, what they did on it, and what it's made of. */
export const PATH_CASES: Partial<Record<string, CapabilityCase>> = {
  addToPath: {
    can: GIVES,
    canElsewhere: LEADS,
    // Refused, since it's no path's: only someone who got in hears that.
    input: ({ given: { assignmentId, lessonId } }) => ({
      assignmentId,
      stop: { kind: "lesson", lessonId },
    }),
  },
  askForLessons: {
    can: GIVES,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({ classSubjectId, gradeKey: "6", itemIds: [randomUUID()] }),
  },
  givePaths: {
    can: GIVES_IN_CLASS,
    canElsewhere: LEADS,
    input: ({ classId, classSubjectId, enrollmentId, given: { lessonId } }) => ({
      classId,
      paths: [
        {
          classSubjectId,
          enrollmentIds: [enrollmentId],
          goalSkillId: randomUUID(),
          stops: [{ kind: "lesson", lessonId }],
        },
      ],
    }),
  },
  seeClassPaths: {
    can: SEES_CLASS,
    canElsewhere: [...LEADS, "counselor"],
    input: ({ classId }) => ({ classId }),
  },
  seeNextStop: {
    can: ["student"],
    canElsewhere: [],
    input: ({ given: { assignmentId } }) => ({ assignmentId }),
  },
  seePathNeeds: {
    can: GIVES_IN_CLASS,
    canElsewhere: LEADS,
    input: ({ classId, personId }) => ({ classId, personIds: [personId], skillId: randomUUID() }),
  },
  seeStopQuestions: {
    can: GIVES,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({ classSubjectId, itemIds: [randomUUID()] }),
  },
  seeStudentSkill: {
    can: SEES_STUDENT,
    canElsewhere: [...LEADS, "counselor"],
    input: ({ personId }) => ({ personId, skillId: randomUUID() }),
  },
  seeStudentWork: {
    can: SEES_STUDENT,
    canElsewhere: [...LEADS, "counselor"],
    input: ({ personId }) => ({ personId }),
  },
};
