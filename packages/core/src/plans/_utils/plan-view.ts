import { prisma } from "@zoonk/db";
import "server-only";
import { arePhaseChallengesRequired } from "../../checkpoints/_utils/phase-challenge-access";
import { getExamAreaColor } from "../../exams/exam-area-colors";
import { readActiveSubscription } from "../../learner/facts/subscription";
import { readFocusTestSummary } from "../../learner/placement/focus-test-summary";
import { getSkillArea } from "../path/graph-areas";
import { type PlanGraph, type PlanSettings } from "../path/plan-state";
import { isReviewOff, readPracticeAmount } from "../path/study-choices";
import { type PlanView } from "../plan-view-contract";
import { listPlanAreaNames } from "./plan-area-order";
import { type PlanContext } from "./plan-context";
import { type PlanReadContext } from "./plan-read-projection";

export function buildAreas({
  graph,
  isExam,
  partAreas,
  settings,
}: {
  graph: PlanGraph;
  isExam: boolean;
  partAreas: ReadonlyMap<string, string>;
  settings: PlanSettings;
}): PlanView["areas"] {
  const names = graph.skills.map((skill) => getSkillArea({ graph, skill }));

  const colorFor = isExam ? getExamAreaColor({ graph }) : null;

  return listPlanAreaNames({ focusAreas: settings.focusAreas, graph }).map((name) => ({
    colorKey: colorFor?.(name) ?? null,
    focusPart: settings.focusParts.find((part) => part.area === name)?.name ?? null,
    focused: settings.focusAreas.includes(name),
    name,
    partOf: partAreas.get(name) ?? null,
    pastBasics: settings.pastBasicsAreas.includes(name),
    reduced: settings.reducedAreas.includes(name),
    skillCount: names.filter((area) => area === name).length,
    skipped: settings.skippedAreas.includes(name),
  }));
}

export async function loadChapterTitles(chapterIds: string[]): Promise<Map<string, string>> {
  const chapters = await prisma.chapter.findMany({
    select: { id: true, title: true },
    where: { id: { in: chapterIds } },
  });

  return new Map(chapters.map((chapter) => [chapter.id, chapter.title]));
}

export function buildSteeringView({
  items,
  mocksAllowed,
  settings,
  today,
}: {
  /** An exam goal whose learner has mock exams: a free learner's plan brings a test instead. */
  mocksAllowed: boolean;
  items: readonly Pick<PlanReadContext["items"][number], "kind" | "status">[];
  settings: PlanSettings;
  /** The learner's day, as a UTC-midnight label, for choices that hold until a day. */
  today: Date;
}): PlanView["steering"] {
  const amount = readPracticeAmount({ settings, today });
  const reviewOff = isReviewOff({ settings, today });

  return {
    difficultyBias: settings.difficultyBias,
    lessonsStudied: items.filter((item) => item.kind === "lesson" && item.status === "done").length,
    mocks: mocksAllowed
      ? {
          cadence: settings.mocks.cadence,
          turns: settings.mocks.turns.flatMap(({ blockId, day, from }) =>
            blockId ? [] : [{ day, from }],
          ),
        }
      : null,
    practice: { amount, until: amount === "usual" ? null : settings.practice.until },
    review: { off: reviewOff, until: reviewOff ? settings.review.until : null },
    skippedActivities: settings.skippedActivities,
  };
}

export function readPlanFocusTest({ goal }: PlanContext) {
  return readFocusTestSummary({ goal });
}

export function readPhaseChallengeAccess(goal: PlanContext["goal"]) {
  return arePhaseChallengesRequired({
    goalKind: goal.kind,
    readSubscription: readActiveSubscription,
    userId: goal.userId,
  });
}
