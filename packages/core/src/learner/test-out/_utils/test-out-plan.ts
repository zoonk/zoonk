import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import "server-only";
import { readDatabaseFacts } from "../../../_utils/read-database-facts";
import {
  loadGoalListeningSkillIds,
  loadListeningSkillIds,
} from "../../../exams/listening/listening-skills";
import { type LearnerExamBlueprint } from "../../../library/exams/words/learner-exam";
import { parsePlanGraph } from "../../../plans/path/plan-state";
import { unique } from "../../_utils/goal-plan-projection";
import { type GoalPlanSource } from "../../_utils/goal-plan-source";
import { type GoalPlanItem, type GoalSkillNode } from "../../_utils/goal-skill-graph";
import { loadPlanEntries } from "../../_utils/plan-entries";
import { loadWritingSkillIds } from "../../writing-skills";

/** Excludes listening-only skills because a text test cannot justify skipping their lessons. */
export type TestOutPlan = {
  items: (GoalPlanItem & { lessonId?: string | null })[];
  /** Its lessons are played on an instrument, which no written question can test. */
  playsInstrument?: boolean;
  skills: Pick<GoalSkillNode, "areaId" | "id">[];
  writtenSkillIds?: ReadonlySet<string>;
};

type SavedSource = GoalPlanSource | null | Promise<GoalPlanSource | null>;

type KnownFacts = {
  tx?: TransactionClient;
  /** The goal's exam blueprint when the request already read it; without it, it's read fresh. */
  blueprint?: LearnerExamBlueprint | null;
  goal?: Pick<Goal, "examBlueprintId" | "kind" | "language" | "targetLanguage"> | null;
  plan?: TestOutPlan;
  source?: SavedSource;
};

async function loadTestOutItems(
  goalId: string,
  known?: SavedSource,
  tx?: TransactionClient,
): Promise<TestOutPlan> {
  const source = await known;

  const loaded =
    source === null
      ? null
      : await loadPlanEntries({
          goalId,
          sharedLibrary: source !== undefined,
          source,
          tx,
          withLeftOut: false,
        });

  if (!loaded) {
    return { items: [], skills: [] };
  }

  return {
    items: loaded.plan.items.map((item) => ({
      chapterId: item.chapterId,
      id: item.id,
      lessonId: item.lessonId,
      skillIds: unique(
        loaded.allEntries
          .filter((entry) => entry.planItemId === item.id)
          .map((entry) => entry.skillId),
      ),
      status: item.status,
    })),
    playsInstrument: parsePlanGraph(loaded.plan.graph).courseOutline?.instrument !== undefined,
    skills: loaded.entries.map((entry) => ({ areaId: entry.areaId, id: entry.skillId })),
  };
}

/** With the goal and its saved plan known, the plan's graph says which skills are listening-only. */
async function loadTestOutListening(
  goalId: string,
  { blueprint, goal, source, tx }: KnownFacts,
): Promise<Set<string>> {
  if (!goal || source === undefined) {
    return goal && goal.kind !== "exam" ? new Set() : loadListeningSkillIds(goalId, tx);
  }

  const saved = await source;
  return loadGoalListeningSkillIds({ blueprint, goal, graph: saved?.graph });
}

/** GETs pass the request's goal and saved source; writes omit them to read after their own changes. */
export async function loadTestOutPlan(
  goalId: string,
  known: KnownFacts = {},
): Promise<TestOutPlan> {
  const [plan, listening, writtenSkillIds] = await readDatabaseFacts(
    known.tx ?? prisma,
    () => known.plan ?? loadTestOutItems(goalId, known.source, known.tx),
    () => loadTestOutListening(goalId, known),
    () =>
      known.goal && known.goal.kind !== "exam"
        ? new Set<string>()
        : loadWritingSkillIds(goalId, known.tx),
  );

  return {
    items: plan.items,
    playsInstrument: plan.playsInstrument,
    skills: plan.skills.filter((skill) => !listening.has(skill.id)),
    writtenSkillIds,
  };
}
