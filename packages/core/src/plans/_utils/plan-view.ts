import { joinPartsByArea } from "@zoonk/ai/tasks/plans/focus-part-names";
import { type Goal, type TransactionClient, db } from "@zoonk/db";
import { getExamAreaColor } from "../../exams/exam-area-colors";
import { getSkillArea } from "../path/graph-areas";
import { type PlanGraph, type PlanSettings } from "../path/plan-state";
import { isReviewOff } from "../path/study-choices";
import { withoutWrittenPractice } from "../path/written-practice";
import { type PlanView } from "../plan-view-contract";
import { listPlanAreaNames } from "./plan-area-order";
import { type PlanReadContext } from "./plan-read-projection";

export function buildAreas({
  goal,
  graph,
  partAreas,
  settings,
}: {
  goal: Pick<Goal, "kind" | "language">;
  graph: PlanGraph;
  partAreas: ReadonlyMap<string, string>;
  settings: PlanSettings;
}): PlanView["areas"] {
  const taught = withoutWrittenPractice({ goal, graph, settings });
  const names = taught.skills.map((skill) => getSkillArea(skill));

  const parts = joinPartsByArea({ language: goal.language, parts: settings.focusParts });

  // Parts that hold the whole area narrow nothing: a subject named beside one of its topics.
  const isNarrowed = ({ area, skillIds }: (typeof parts)[number]) =>
    taught.skills.some(
      (skill) => getSkillArea(skill) === area && !skillIds.includes(skill.skillId),
    );

  const colorFor = goal.kind === "exam" ? getExamAreaColor({ graph }) : null;

  return listPlanAreaNames({ focusAreas: settings.focusAreas, graph: taught }).map((name) => ({
    colorKey: colorFor?.(name) ?? null,
    focusPart: parts.find((part) => part.area === name && isNarrowed(part))?.name ?? null,
    focused: settings.focusAreas.includes(name),
    name,
    partOf: partAreas.get(name) ?? null,
    pastBasics: settings.pastBasicsAreas.includes(name),
    reduced: settings.reducedAreas.includes(name),
    skillCount: names.filter((area) => area === name).length,
    skipped: settings.skippedAreas.includes(name),
  }));
}

export async function loadChapterTitles(
  chapterIds: string[],
  client: TransactionClient = db,
): Promise<Map<string, string>> {
  const chapters = await client.query.chapters.findMany({
    columns: { id: true, title: true },
    where: { id: { in: [...chapterIds] } },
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
    practice: { amount: "usual", until: null },
    review: { off: reviewOff, until: reviewOff ? settings.review.until : null },
    skippedActivities: settings.skippedActivities,
  };
}
