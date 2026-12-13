import "server-only";
import { type Goal, type Plan, type PlanItem, type TransactionClient, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { readLanguageAim } from "../../language/aims/language-aims";
import { readGoalLanguageFocus } from "../../language/aims/language-focus";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { type SavedPlan } from "../../learner/facts/saved-plan";
import { fromIsoDate, toIsoDate } from "../path/plan-date";
import { type ExistingPlanItem } from "../path/plan-items";
import {
  type PlanState,
  parsePlanGraph,
  parsePlanPhases,
  parsePlanSettings,
} from "../path/plan-state";
import { readSelectedItemFacts } from "./selected-item-contract";

export type ContextPlanItem = ExistingPlanItem & { facts?: PlanItem["facts"] };

export type PlanContext = {
  goal: Goal;
  items: ContextPlanItem[];
  plan: Pick<
    Plan,
    | "buildFailedAt"
    | "id"
    | "inputsKey"
    | "lessonsAskedAt"
    | "inputVersion"
    | "noticeWaitUntil"
    | "sourceVersion"
    | "sourceSkillIds"
    | "version"
  >;
  phases: ReturnType<typeof parsePlanPhases>;
  state: PlanState;
  timeZone: string;
  today: Date;
};

const itemSelect = {
  chapterId: true,
  completedAt: true,
  facts: true,
  id: true,
  kind: true,
  lessonId: true,
  lessons: true,
  phase: true,
  position: true,
  skillId: true,
  status: true,
  titleSnapshot: true,
} as const;

/** The same item fields whether the plan was read here or by `readSavedPlan`. */
function toContextItem(item: Pick<PlanItem, keyof typeof itemSelect>): ContextPlanItem {
  return {
    chapterId: item.chapterId,
    completedAt: item.completedAt,
    facts: readSelectedItemFacts(item.facts),
    id: item.id,
    kind: item.kind,
    lessonId: item.lessonId,
    lessons: item.lessons,
    phase: item.phase,
    position: item.position,
    skillId: item.skillId,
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

function loadPlan(goalId: string, db: TransactionClient) {
  return db.plan.findUnique({
    include: { items: { orderBy: { position: "asc" }, select: itemSelect } },
    where: { goalId },
  });
}

export async function loadPlanContext({
  db = prisma,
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
  const plan = saved === undefined ? await loadPlan(goal.id, db) : saved;

  if (!plan) {
    return null;
  }

  const zone = getAnswerTimeZone({ goal, timeZone });

  return {
    goal,
    items: plan.items.map((item) => toContextItem(item)),
    phases: parsePlanPhases(plan.phases),
    plan: {
      buildFailedAt: plan.buildFailedAt,
      id: plan.id,
      inputVersion: plan.inputVersion,
      inputsKey: plan.inputsKey,
      lessonsAskedAt: plan.lessonsAskedAt,
      noticeWaitUntil: plan.noticeWaitUntil,
      sourceSkillIds: plan.sourceSkillIds,
      sourceVersion: plan.sourceVersion,
      version: plan.version,
    },
    state: getPlanState({ goal, plan }),
    timeZone: zone,
    today: getDateInTimeZone({ date: now, timeZone: zone }),
  };
}
