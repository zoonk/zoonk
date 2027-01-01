import { randomUUID } from "node:crypto";
import { type CapabilityCase } from "./capability-cases";
import { BLANK_CLASS, getOwnVersionId } from "./own-work";
import { type WorldPlace } from "./school-world";

const LEADS = ["coordinator", "principal"] as const;
const TEACHES = ["homeroom", "mathTeacher", "substitute"] as const;
const PLANS = [...LEADS, ...TEACHES] as const;
/** What's math's names its own teacher, so whoever has the rest of the class isn't here (teaching.test.ts). */
const PLANS_MATH = [...LEADS, "mathTeacher", "substitute"] as const;
const SEES_CLASSES = [...PLANS, "counselor", "helper", "office", "townOffice"] as const;

/** One planned class, for whoever teaches it and whoever looks after the school's classes. */
const onPlan = {
  can: PLANS_MATH,
  canElsewhere: LEADS,
  input: ({ sessionId }: WorldPlace) => ({ sessionId }),
};

/** Whoever made it, and neither a colleague of the same class nor who leads the school. */
const MADE_IT = { can: ["mathTeacher"], canElsewhere: [] } as const;

const PLACE = { day: "2026-09-16", slot: 1 };

/** The library, and the classes planned from it. Most changes are refused for their made-up plan, and only someone who got in hears it. */
export const TEACHING_CASES: Partial<Record<string, CapabilityCase>> = {
  answerNewerPlan: {
    ...onPlan,
    input: ({ sessionId }) => ({ planId: randomUUID(), revision: 0, sessionId, take: false }),
  },
  answerPlan: {
    ...onPlan,
    input: ({ sessionId }) => ({
      read: { planId: null, revision: 0 },
      sessionId,
      state: null,
      words: "Lovely start",
    }),
  },
  askOwnLessonAgain: {
    can: PLANS_MATH,
    canElsewhere: LEADS,
    input: ({ classSubjectId, ownLessonId }) => ({ classSubjectId, lessonId: ownLessonId }),
  },
  askQuestions: {
    can: PLANS_MATH,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({ about: { classSubjectId }, age: 11, ids: [randomUUID()] }),
  },
  changeClassPlan: {
    ...onPlan,
    input: ({ sessionId }) => ({ content: BLANK_CLASS, revision: 0, said: "Shorter", sessionId }),
  },
  changePlanLinks: {
    ...onPlan,
    input: ({ sessionId }) => ({ links: [], planId: randomUUID(), revision: 0, sessionId }),
  },
  keepOwnLessons: {
    can: PLANS_MATH,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({
      classSubjectId,
      gradeKey: "6",
      lessons: [{ id: randomUUID(), itemId: null, kind: "own", title: "Our walk" }],
      mayUse: true,
    }),
  },
  listOwnItem: {
    can: PLANS,
    canElsewhere: PLANS,
    input: ({ ownItemId, schoolId }) => ({ itemId: ownItemId, schoolId }),
    shows: ({ ownItemId }) => ownItemId,
  },
  listOwnItemNames: {
    can: PLANS,
    canElsewhere: PLANS,
    input: ({ ownItemId }) => ({ itemIds: [ownItemId] }),
    shows: ({ ownItemId }) => ownItemId,
  },
  listOwnItems: {
    can: PLANS,
    canElsewhere: PLANS,
    input: ({ schoolId }) => ({ schoolId }),
    shows: ({ ownItemId }) => ownItemId,
  },
  listOwnLessons: {
    can: PLANS,
    canElsewhere: PLANS,
    input: ({ schoolId }) => ({ schoolId }),
    shows: ({ ownLessonId }) => ownLessonId,
  },
  listOwnVersions: {
    ...MADE_IT,
    input: ({ ownItemId }) => ({ itemId: ownItemId }),
    shows: getOwnVersionId,
  },
  listPlansToRead: {
    can: SEES_CLASSES,
    canElsewhere: SEES_CLASSES,
    input: ({ schoolId }) => ({ schoolId }),
  },
  listTeaching: {
    can: TEACHES,
    canElsewhere: TEACHES,
    input: () => ({ range: { days: 7, kind: "ahead" } }),
    shows: ({ schoolId }) => schoolId,
  },
  movePlan: {
    ...onPlan,
    input: ({ sessionId }) => ({ itemId: randomUUID(), sessionId, to: PLACE }),
  },
  planOwnTopic: {
    can: PLANS_MATH,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({
      ...PLACE,
      classSubjectId,
      gradeKey: null,
      title: "Trip to the river",
    }),
  },
  removePlan: { ...onPlan, input: ({ sessionId }) => ({ itemId: randomUUID(), sessionId }) },
  savePlans: {
    can: PLANS_MATH,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({
      classSubjectId,
      gradeKey: null,
      plans: [{ ...PLACE, itemId: randomUUID(), planId: null }],
    }),
  },
  seeAskedQuestions: {
    can: PLANS_MATH,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({ about: { classSubjectId }, age: 11, ids: [randomUUID()] }),
  },
  seeClassToPlan: {
    can: PLANS_MATH,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({ classSubjectId, gradeKey: null }),
  },
  seePlan: { ...onPlan },
  seeStanding: {
    can: [...PLANS_MATH, "counselor"],
    canElsewhere: [...LEADS, "counselor"],
    input: ({ classSubjectId }) => ({ classSubjectId, skillIds: [] }),
  },
  seeWithoutNames: {
    can: PLANS_MATH,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({ classSubjectId, message: "Step 2 is wrong" }),
  },
  sendPlans: {
    can: PLANS_MATH,
    canElsewhere: LEADS,
    input: ({ classSubjectId, sessionId }) => ({ classSubjectId, sessionIds: [sessionId] }),
  },
  undoPlanChange: { ...onPlan, input: ({ sessionId }) => ({ revision: 0, sessionId }) },
  writePlanWords: {
    ...onPlan,
    input: ({ sessionId }) => ({ revision: 0, sessionId, words: "Leave at 9:10" }),
  },
};
