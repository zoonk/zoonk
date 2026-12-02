import { type LessonLimit } from "@zoonk/learn/_components/help-limit-notice";
import {
  type StudyBlock,
  type StudyMomentView,
  type StudySessionSummary,
} from "@zoonk/learn/session/session-types";
import { CERTIFICATE_CODE } from "./story-beat-fixtures";

type OwnedCertificateFacts = StudyMomentView["certificates"][number];

export const GOAL_ID = "5b1c8f0e-6c1d-4a51-9f7e-1d2f3a4b5c6d";
const SESSION_ID = "7c2d9a1f-7d2e-4b62-8a8f-2e3a4b5c6d7e";

type BlockInput = Pick<StudyBlock, "kind" | "position" | "status" | "title"> & Partial<StudyBlock>;

function block({ kind, position, status, title, ...rest }: BlockInput): StudyBlock {
  return {
    answered: 0,
    areaId: null,
    areas: [],
    brainPower: 0,
    canDo: null,
    canTestOut: false,
    capsules: [],
    chapterId: null,
    checkpoint: null,
    estimatedBrainPower: 12,
    estimatedMinutes: 5,
    extra: false,
    fullReview: false,
    id: `00000000-0000-4000-8000-00000000000${position}`,
    kind,
    lesson: kind === "learn" ? { setAside: false, status: "ready" } : null,
    lessonId: kind === "learn" ? `10000000-0000-4000-8000-00000000000${position}` : null,
    maps: null,
    mistakesOnly: false,
    netScored: false,
    oftenTested: false,
    opensInPlayer: kind === "learn",
    planItemId: null,
    planItemKey: null,
    position,
    practiceNumber: null,
    preparing: false,
    questions: 8,
    refresh: false,
    reinforcement: false,
    screen: kind === "learn" ? "lesson" : "session",
    skip: "offer",
    skipRevision: null,
    status,
    subject: null,
    title,
    topics: [],
    waitReason: null,
    weakest: false,
    ...rest,
  };
}

export const REVIEW = block({
  capsules: [
    {
      format: "swipe",
      key: "inside-the-atom",
      lessonId: null,
      opened: false,
      questions: 4,
      title: "Inside the atom",
    },
  ],
  estimatedMinutes: 4,
  kind: "review",
  position: 0,
  status: "completed",
  title: null,
});

const LESSON_DONE = block({
  kind: "learn",
  position: 1,
  status: "completed",
  title: "What everything is made of",
});

export const LESSON_NEXT = block({
  kind: "learn",
  position: 2,
  status: "pending",
  title: "Writing very big and very small numbers",
});

export const PRACTICE = block({
  estimatedMinutes: 6,
  kind: "practice",
  position: 3,
  status: "pending",
  title: null,
  topics: ["Scientific notation", "Atoms"],
});

const LAST_LESSON = block({
  kind: "learn",
  position: 4,
  status: "pending",
  title: "How atoms hold together",
});

export const DAY: readonly StudyBlock[] = [REVIEW, LESSON_DONE, LESSON_NEXT, PRACTICE, LAST_LESSON];

const MONTH_LIMIT: LessonLimit = {
  availableAt: "2026-12-14T12:00:00.000Z",
  period: "rolling30Days",
  status: "limitReached",
  tier: "free",
};

export type Availability = NonNullable<NonNullable<StudyMomentView["next"]>["availability"]>;

export const HELD: Availability = {
  limit: {
    availableAt: MONTH_LIMIT.availableAt ?? null,
    limit: 10,
    period: "rolling30Days",
    resource: "lessonStart",
    tier: "free",
  },
  status: "limitReached",
};

export function moment({
  availability,
  next = LESSON_NEXT,
}: { availability?: Availability; next?: StudyBlock | null } = {}): StudyMomentView {
  return {
    blockId: LESSON_DONE.id,
    blocks: [...DAY],
    brainPower: 12,
    capsulesOpened: 0,
    ceremony: null,
    certificates: [CERTIFICATE],
    checkpoint: null,
    completedMissions: [],
    correct: 8,
    dayProgress: { catchUp: null, lead: "left", lessonsComing: false, percent: 40 },
    deferredLessonsCount: 0,
    finishedChapter: null,
    finishedChapterId: null,
    fullMeal: { bonus: 20, paid: false },
    goalId: GOAL_ID,
    milestones: [],
    minutes: { dailyGoal: 25, done: 9, left: 16, planned: 25 },
    missions: [],
    netScore: null,
    next: next
      ? {
          availability,
          block: next,
          opensInPlayer: next.kind === "learn",
          target: { blockId: next.id, kind: "block" },
        }
      : null,
    nextBlockId: next?.id ?? null,
    reached: { energy: null, level: null },
    reminderOffer: null,
    sessionBar: { completed: 2, total: 5 },
    sessionCompleted: next === null,
    sessionId: SESSION_ID,
    testOutOffer: null,
    topHyperdrive: 0,
    total: 10,
  };
}

export const CERTIFICATE: OwnedCertificateFacts = {
  canDo: [],
  category: "science",
  code: CERTIFICATE_CODE,
  completedOn: "2026-12-01",
  courseId: "30000000-0000-4000-8000-000000000001",
  courseLevel: "beginner",
  kind: "course",
  language: "en",
  lessonsStudied: 42,
  lessonsTestedOut: 3,
  level: null,
  locked: true,
  minutes: 380,
  recipientName: "Ana Souza",
  shownAt: null,
  targetLanguage: null,
  title: "Chemistry: the basics",
  topics: ["Atoms", "Bonds", "Reactions"],
};

export const MONDAY = Date.parse("2026-11-30T00:00:00Z");
export const DAY_MS = 86_400_000;
export const TODAY_INDEX = 1;
const STUDIED_MINUTES = 14;
const STUDIED = [true, true, false, false, false, false, false];

export function summary(input: Partial<StudySessionSummary>): StudySessionSummary {
  return {
    accuracy: 0.8,
    belt: null,
    bestStreak: 5,
    brainPower: 79,
    buddyAte: { fixes: 0, newIdeas: 2, reviews: 1 },
    capsulesSealed: [],
    ceremony: null,
    certificates: [],
    comesBack: [],
    correct: 19,
    energy: null,
    extraTime: { available: false, lessons: [], maps: null, minutes: 0, reason: "dayOver" },
    finished: true,
    fullMeal: false,
    minutes: STUDIED_MINUTES,
    missions: [],
    mistakesSaved: 0,
    netScore: null,
    newCards: [],
    preparation: { after: null, before: null },
    progress: { after: 0.41, before: 0.38 },
    questions: 24,
    reminderOffer: { time: "21:00", timeZone: "America/Sao_Paulo" },
    sessionId: SESSION_ID,
    skillsMoved: [],
    status: "completed",
    tomorrow: { title: "More confined, more jittery" },
    topHyperdrive: 0,
    week: {
      days: STUDIED.map((done, index) => ({
        completed: done ? 3 : 0,
        date: new Date(MONDAY + index * DAY_MS),
        goalMinutes: 15,
        hitGoal: done,
        isToday: index === TODAY_INDEX,
        kind: "study" as const,
        minutes: done ? STUDIED_MINUTES : 0,
        studied: done,
        total: 3,
      })),
    },
    ...input,
  };
}
