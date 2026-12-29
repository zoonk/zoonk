import "server-only";
import { type Goal, type Plan, type PlanItem, type TransactionClient, db } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { readLanguageAim } from "../../language/aims/language-aims";
import { readGoalLanguageFocus } from "../../language/aims/language-focus";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { type SavedPlan, loadSavedPlan } from "../../learner/facts/saved-plan";
import { fromIsoDate, toIsoDate } from "../path/plan-date";
import { type ExistingPlanItem } from "../path/plan-items";
import { type PlanState, parsePlanGraph, parsePlanSettings } from "../path/plan-state";
import { readPlanItemFacts } from "./plan-item-facts";

export type ContextPlanItem = ExistingPlanItem & { facts?: PlanItem["facts"] };

export type PlanContext = {
  goal: Goal;
  items: ContextPlanItem[];
  plan: Pick<
    Plan,
    | "buildFailedAt"
    | "id"
    | "inputsKey"
    | "lastStage"
    | "lessonsAskedAt"
    | "inputVersion"
    | "noticeWaitUntil"
    | "sourceSkillIds"
    | "version"
  >;
  state: PlanState;
  timeZone: string;
  today: Date;
};

/** What working a path out reads, so a page can ask where a stranger's would begin. */
export type PathContext = Pick<PlanContext, "items" | "state" | "timeZone"> & {
  goal: Pick<
    Goal,
    | "audience"
    | "contentCountry"
    | "details"
    | "examBlueprintId"
    | "id"
    | "kind"
    | "language"
    | "openingLessonId"
    | "organizationId"
    | "planRevealedAt"
    | "primaryCourseId"
    | "productId"
    | "targetLanguage"
    | "title"
    | "userId"
  >;
  plan: Pick<Plan, "id" | "lastStage">;
};

function toContextItem(item: SavedPlan["items"][number]): ContextPlanItem {
  return {
    chapterId: item.chapterId,
    completedAt: item.completedAt,
    facts: readPlanItemFacts(item.facts),
    id: item.id,
    kind: item.kind,
    lessonId: item.lessonId,
    lessons: item.lessons,
    position: item.position,
    skillId: item.skillId,
    stage: item.stage,
    stageId: item.stageId,
    status: item.status,
    titleSnapshot: item.titleSnapshot,
  };
}

export function getPlanState({
  goal,
  plan,
}: {
  goal: Pick<Goal, "details" | "kind" | "targetDate">;
  plan: Pick<Plan, "graph" | "settings">;
}): PlanState {
  return {
    goal: {
      aim:
        goal.kind === "language" && isJsonObject(goal.details)
          ? readLanguageAim(goal.details)
          : null,
      languageFocus: readGoalLanguageFocus(goal),
      targetDate: goal.kind === "exam" && goal.targetDate ? toIsoDate(goal.targetDate) : null,
    },
    graph: parsePlanGraph(plan.graph),
    settings: parsePlanSettings(plan.settings),
  };
}

export function getStateTargetDate(state: PlanState): Date | null {
  return state.goal.targetDate ? fromIsoDate(state.goal.targetDate) : null;
}

export async function loadPlanContext({
  db: client = db,
  goal,
  now = new Date(),
  saved,
  timeZone,
}: {
  db?: TransactionClient;
  goal: Goal;
  now?: Date;
  /** A GET's `readSavedPlan` row, so the request reads the plan once; writes leave it out. */
  saved?: SavedPlan | null;
  timeZone?: string | null;
}): Promise<PlanContext | null> {
  const plan = saved === undefined ? await loadSavedPlan(goal.id, client) : saved;

  if (!plan) {
    return null;
  }

  const zone = getAnswerTimeZone({ goal, timeZone });

  return {
    goal,
    items: plan.items.map((item) => toContextItem(item)),
    plan: {
      buildFailedAt: plan.buildFailedAt,
      id: plan.id,
      inputVersion: plan.inputVersion,
      inputsKey: plan.inputsKey,
      lastStage: plan.lastStage,
      lessonsAskedAt: plan.lessonsAskedAt,
      noticeWaitUntil: plan.noticeWaitUntil,
      sourceSkillIds: plan.sourceSkillIds,
      version: plan.version,
    },
    state: getPlanState({ goal, plan }),
    timeZone: zone,
    today: getDateInTimeZone({ date: now, timeZone: zone }),
  };
}
