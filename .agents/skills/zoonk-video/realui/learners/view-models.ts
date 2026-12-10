// A sample learner's screens as the app's own view models, typed against core with no `any`, so a
// contract change fails the type check (npm run typecheck) instead of drawing a wrong screen.

import { type GoalView } from "@repo/packages/core/src/goals/goal-contract.ts";
import { type PlanPathView } from "@repo/packages/core/src/plans/plan-path-view-contract.ts";
import { type GoalNext, type GoalStop } from "@repo/packages/core/src/sets/set-contract.ts";
import { type GoalMission } from "@repo/packages/learn/src/missions/mission-links.ts";
import { type RevealedPlan } from "@repo/packages/learn/src/onboarding/onboarding-actions.ts";
import { type TodayScreen } from "@repo/packages/learn/src/today/today-screen.tsx";
import { type ComponentProps } from "react";
import { TODAY } from "../story";
import { type SampleLearner } from "./learners";

type GoalTodayView = ComponentProps<typeof TodayScreen>["today"];
type GoalNextSet = Extract<GoalNext, { status: "set" }>;
type PathPhase = PlanPathView["phases"][number];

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

/** The plan's first set, before any lesson: its first three lessons and what follows them. */
export function firstSet(learner: SampleLearner): GoalNextSet {
  const stops: GoalStop[] = learner.lessons
    .slice(0, 3)
    .map((lesson, position) => ({
      answeredShare: 0,
      big: false,
      blockId: null,
      canSkip: true,
      fullPaper: false,
      hold: null,
      key: `lesson:${uuid(`${learner.goalId}-lesson-${position}`)}`,
      kind: "lesson",
      lessonId: uuid(`${learner.goalId}-lesson-${position}`),
      minutes: lesson.minutes,
      number: null,
      planItemId: null,
      questions: null,
      sessionId: null,
      status: "todo",
      summary: null,
      title: lesson.title,
      wait: null,
    }));

  return {
    exam: null,
    following: learner.following,
    nextKey: stops[0]?.key ?? null,
    review: null,
    set: { id: uuid(`${learner.goalId}-set-1`), kind: "lessons", stops, title: learner.set },
    status: "set",
  };
}

function phase(learner: SampleLearner, index: number): PathPhase {
  const input = learner.phases[index]!;
  return {
    chapters: [],
    checkpoint: { locked: false, planItemId: null, startable: false, state: "upcoming" },
    index,
    kind: "learn",
    lessonShare: 1 / learner.phases.length,
    lessonsDone: 0,
    lessonsTotal: 40,
    milestone: input.milestone,
    name: input.name,
    state: index === 0 ? "current" : "upcoming",
  };
}

export function planView(learner: SampleLearner): PlanPathView {
  const { goal } = learner;
  const phases = learner.phases.map((_, index) => phase(learner, index));
  return {
    access: { mocksRequirePlus: false },
    areas: [],
    bases: null,
    challengesLeft: 0,
    changes: [],
    course: null,
    currentPhase: phases.length > 0 ? 0 : null,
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
            options: learner.choice.options.map((name) => ({ name, shortName: null })),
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
    examDocument: "notice",
    focusTest: null,
    goalId: learner.goalId,
    keepsStudying: false,
    languageAim: null,
    next: null,
    notice: null,
    numbers: { known: 0, studied: 0, total: phases.length * 40 },
    ownLevel: null,
    pendingRedos: [],
    phases,
    planId: learner.planId,
    ready: true,
    state: null,
    steering: {
      difficultyBias: "standard",
      lessonsStudied: 0,
      practiceBias: "balanced",
      skippedActivities: [],
    },
    tools: [],
    writtenPractice: null,
  };
}

/** What onboarding's last screen reads: the first set, the path's phases and an exam's subjects. */
export function revealedPlan(learner: SampleLearner): RevealedPlan {
  return {
    next: firstSet(learner),
    plan: planView(learner),
    subjects:
      learner.subjects.length > 0
        ? learner.subjects.map((subject, index) => ({
            key: `subject-${index}`,
            name: subject.name,
            topics: Array.from(
              { length: subject.topics },
              (_, topic) => `${subject.shortName} ${topic + 1}`,
            ),
          }))
        : null,
  };
}

/** Today on the plan's first day, before any lesson: the first set, the missions and the week. */
export function todayView(learner: SampleLearner): GoalTodayView {
  const next = firstSet(learner);
  const first = next.set.stops[0]!;
  const monday = new Date(`${today}T12:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));

  const missions: GoalMission[] = [
    {
      detail: { title: first.title ?? "" },
      done: 0,
      kind: "somethingNew",
      opens: { goalId: learner.goalId, kind: "stop", setId: next.set.id, stopKey: first.key },
      status: "todo",
      total: 1,
    },
    { done: 0, kind: "askBuddy", opens: { kind: "buddy" }, status: "todo", total: 1 },
  ];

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
      next.set.stops.flatMap(({ lessonId }) => (lessonId ? [[lessonId, "ready"] as const] : [])),
    ),
    missions,
    next,
    notice: null,
    progress: { lessons: { done: 0, total: 160 }, measure: "lessons", value: 0 },
    rebuild: null,
    sourceChange: null,
    suggestedGoal: null,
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
