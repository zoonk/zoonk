import "server-only";
import { prisma } from "@zoonk/db";
import { arePhaseChallengesRequired } from "../../checkpoints/_utils/phase-challenge-access";
import { getExamAreaColor } from "../../exams/exam-area-colors";
import { readActiveSubscription } from "../../learner/facts/subscription";
import { readFocusTestSummary } from "../../learner/placement/focus-test-summary";
import { getSkillArea } from "../path/graph-areas";
import { type PlanGraph, type PlanSettings } from "../path/plan-state";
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
  settings,
}: {
  items: readonly Pick<PlanReadContext["items"][number], "kind" | "status">[];
  settings: PlanSettings;
}): PlanView["steering"] {
  return {
    difficultyBias: settings.difficultyBias,
    lessonsStudied: items.filter((item) => item.kind === "lesson" && item.status === "done").length,
    practiceBias: settings.practiceBias,
    skippedActivities: settings.skippedActivities,
  };
}

export function readPlanFocusTest({ goal, timeZone, today }: PlanContext) {
  return readFocusTestSummary({ goal, localDate: today, timeZone });
}

export function readPhaseChallengeAccess(goal: PlanContext["goal"]) {
  return arePhaseChallengesRequired({
    goalKind: goal.kind,
    readSubscription: readActiveSubscription,
    userId: goal.userId,
  });
}
