// A sample learner's screens as the app's own view models, typed against core with no `any`, so a
// contract change fails the type check (npm run typecheck) instead of drawing a wrong screen.

import { type GoalView } from "@repo/packages/core/src/goals/goal-contract.ts";
import { type PlanPathView } from "@repo/packages/core/src/plans/plan-path-view-contract.ts";
import { type GoalNext, type GoalStop } from "@repo/packages/core/src/stops/goal-next-contract.ts";
import { type RevealedPlan } from "@repo/packages/learn/src/onboarding/onboarding-actions.ts";
import { type TodayScreen } from "@repo/packages/learn/src/today/today-screen.tsx";
import { type ComponentProps } from "react";
import { firstMissions } from "../learn/first-missions";
import { openingBlocks, studyStages, pathPlan } from "../learn/plan";
import { PRACTICE } from "../learn/today";
import { TODAY } from "../story";
import { type SampleLearner } from "./learners";

type GoalTodayView = ComponentProps<typeof TodayScreen>["today"];
type GoalNextStudy = Extract<GoalNext, { status: "study" }>;

const today = TODAY.slice(0, 10);

/** A stable UUID per seed: ids sent to an API must be UUIDs. */
function uuid(seed: string): string {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `5b0e8a52-6f0b-4a8e-9a43-${hash.toString(16).padStart(12, "0").slice(-12)}`;
}

export function goalView(learner: SampleLearner): GoalView {
  const { goal } = learner;
  return {
    audience: null,
    contentCountry: null,
    countryDependent: false,
    createdAt: `${today}T15:00:00.000Z`,
    details: { answered: [] },
    displayName: goal.displayName,
    examBlueprintId: null,
    examCountry: null,
    examDate: goal.examDate,
    examplesCountry: null,
    id: learner.goalId,
    isActive: true,
    kind: goal.kind,
    language: learner.lang,
    languageCountry: null,
    languageFlag: goal.languageFlag,
    plan: null,
    primaryCourseId: null,
    prompt: goal.text,
    readingScript: null,
    rebuild: "none",
    regionChoices: [],
    scriptChoices: [],
    status: "active",
    suggested: [],
    targetLanguage: goal.targetLanguage,
    targetRegion: goal.targetRegion,
    timezone: "America/Sao_Paulo",
    title: goal.title,
  };
}

/** The plan's first block, before any lesson: its opening chapter and what follows it. */
/** The first block, with its first `done` lessons finished: a learner coming back opens on the next one. */
export function firstBlock(learner: SampleLearner, done = 0): GoalNextStudy {
  const blocks = openingBlocks(learner.chapters);
  const stops: GoalStop[] = learner.lessons
    .slice(0, blocks[0]!.lessons)
    .map((lesson, position) => ({
      answeredShare: position < done ? 1 : 0,
      blockId: null,
      canSkip: position >= done,
      characterName: null,
      closes: null,
      fullPaper: false,
      hold: null,
      key: `lesson:${uuid(`${learner.goalId}-lesson-${position}`)}`,
      kind: "lesson",
      lessonId: uuid(`${learner.goalId}-lesson-${position}`),
      minutes: null,
      number: null,
      planItemId: null,
      practiceKey: null,
      questions: null,
      sessionId: null,
      stage: null,
      status: position < done ? "done" : "todo",
      summary: null,
      title: lesson.title,
      wait: null,
    }));

  stops.push(PRACTICE);
  return {
    block: { kind: "lessons", stops, subject: null, title: blocks[0]!.title },
    datedMock: null,
    exam: null,
    following: blocks[1] ?? null,
    nextKey: stops.find((stop) => stop.status !== "done")?.key ?? null,
    returning: null,
    review: null,
    stage: (() => {
      const stage = planView(learner).stages[0];
      return stage ? { ...stage, lessonsDone: done } : null;
    })(),
    status: "study",
  };
}

export function planView(learner: SampleLearner): PlanPathView {
  const { goal } = learner;
  const stages = studyStages(learner.chapters, goal.kind === "language");
  return {
    ...pathPlan({ goalId: learner.goalId, stages }),
    planId: learner.planId,
    examChoices: learner.choice
      ? [
          {
            group: learner.choice.group,
            leftOut: {
              examPoints: null,
              examQuestions: null,
              name: learner.choice.group,
              points: null,
              questions: null,
            },
            options: learner.choice.options.map((name) => ({
              fixedPick: null,
              name,
              shortName: null,
            })),
            required: false,
            subjects: [learner.choice.picked],
            take: 1,
          },
        ]
      : [],
    examDate: goal.examDate
      ? {
          date: goal.examDate,
          earlierNotice: false,
          estimated: false,
          namedMonth: false,
          noSitting: null,
          noticeDay: null,
          over: false,
        }
      : null,
  };
}

export function revealedPlan(learner: SampleLearner): RevealedPlan {
  return { next: firstBlock(learner), plan: planView(learner) };
}

/** The first day, before any lesson counts toward a mission. */
export function todayView(learner: SampleLearner, done = 0): GoalTodayView {
  const next = firstBlock(learner, done);
  const monday = new Date(`${today}T12:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));

  return {
    allowance: null,
    exam: null,
    examChoice: null,
    focusTest: null,
    goal: {
      displayName: learner.goal.displayName,
      examDocument: "notice",
      id: learner.goalId,
      kind: learner.goal.kind,
      title: learner.goal.title,
    },
    insight: null,
    lessonStatus: Object.fromEntries(
      next.block.stops.flatMap(({ lessonId }) => (lessonId ? [[lessonId, "ready"] as const] : [])),
    ),
    dailyMissionsTomorrow: false,
    missions: [],
    onboardingMissions: firstMissions({ goal: goalView(learner), next }),
    next,
    notice: null,
    // An exam goal measures preparation; every other goal, its path's lessons.
    progress:
      learner.goal.kind === "exam"
        ? { measure: "preparation", value: 0, weekGain: 0 }
        : {
            lessons: { done: 0, total: planView(learner).numbers.total },
            measure: "lessons",
            value: 0,
          },
    rebuild: null,
    sourceChange: null,
    uploadRequest: null,
    userId: uuid(`learner-${learner.goalId}`),
    week: {
      days: Array.from({ length: 7 }, (_, offset) => {
        const date = new Date(monday);
        date.setUTCDate(monday.getUTCDate() + offset);
        return { date: date.toISOString().slice(0, 10), seconds: 0, studied: false };
      }),
      daysStudied: 0,
      today,
    },
  };
}
