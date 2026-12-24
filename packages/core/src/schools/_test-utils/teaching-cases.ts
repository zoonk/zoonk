import { randomUUID } from "node:crypto";
import { type CapabilityCase } from "./capability-cases";
import { type WorldPlace } from "./school-world";

const LEADS = ["coordinator", "principal"] as const;
const TEACHES = ["homeroom", "mathTeacher", "substitute"] as const;
const PLANS = [...LEADS, ...TEACHES] as const;
const SEES_CLASSES = [...PLANS, "counselor", "helper", "office", "townOffice"] as const;

/** One planned class, for whoever teaches it and whoever looks after the school's classes. */
const onPlan = {
  can: PLANS,
  canElsewhere: LEADS,
  input: ({ sessionId }: WorldPlace) => ({ sessionId }),
};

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
    can: PLANS,
    canElsewhere: LEADS,
    input: ({ classSubjectId, ownLessonId }) => ({ classSubjectId, lessonId: ownLessonId }),
  },
  changeClassPlan: {
    ...onPlan,
    input: ({ sessionId }) => ({
      content: {
        hasCheck: true,
        hasWorksheet: true,
        minutes: 50,
        plan: {
          activity: {
            answer: "",
            groupSize: null,
            groups: "",
            prepare: null,
            question: "",
            safety: null,
            steps: [],
            title: "",
            trouble: "",
          },
          ahead: "",
          behind: "",
          bring: [],
          goal: "",
          mistakes: [],
          rooms: { projector: [], tablets: [] },
          steps: [],
          title: "",
        },
      },
      revision: 0,
      said: "Shorter",
      sessionId,
    }),
  },
  changePlanLinks: {
    ...onPlan,
    input: ({ sessionId }) => ({ links: [], planId: randomUUID(), revision: 0, sessionId }),
  },
  keepOwnLessons: {
    can: PLANS,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({
      classSubjectId,
      gradeKey: "6",
      lessons: [{ id: randomUUID(), itemId: null, title: "Our walk" }],
      mayUse: true,
    }),
  },
  listOwnItem: {
    can: PLANS,
    canElsewhere: PLANS,
    input: ({ ownItemId, schoolId }) => ({ itemId: ownItemId, schoolId }),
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
  removePlan: { ...onPlan, input: ({ sessionId }) => ({ itemId: randomUUID(), sessionId }) },
  savePlans: {
    can: PLANS,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({
      classSubjectId,
      gradeKey: null,
      plans: [{ ...PLACE, itemId: randomUUID(), planId: null }],
    }),
  },
  seeClassToPlan: {
    can: PLANS,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({ classSubjectId, gradeKey: null }),
  },
  seePlan: { ...onPlan },
  seeStanding: {
    can: [...PLANS, "counselor"],
    canElsewhere: [...LEADS, "counselor"],
    input: ({ classSubjectId }) => ({ classSubjectId, skillIds: [] }),
  },
  seeWithoutNames: {
    can: PLANS,
    canElsewhere: LEADS,
    input: ({ classSubjectId }) => ({ classSubjectId, message: "Step 2 is wrong" }),
  },
  sendPlans: {
    can: PLANS,
    canElsewhere: LEADS,
    input: ({ classSubjectId, sessionId }) => ({ classSubjectId, sessionIds: [sessionId] }),
  },
  undoPlanChange: { ...onPlan, input: ({ sessionId }) => ({ revision: 0, sessionId }) },
};
