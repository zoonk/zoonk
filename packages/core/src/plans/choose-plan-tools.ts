import "server-only";
import { type Goal } from "@zoonk/db";
import { trackPlanEdited } from "../analytics/track-plan-edited";
import { getToolKey } from "../library/chapters/chapter-tools";
import { type SetupLesson, findSetupLesson } from "../library/tools/find-or-create-setup-lesson";
import { type SetupLessonWriting } from "../library/tools/setup-lesson-contract";
import { withOnboardingMissions } from "../onboarding-missions/with-onboarding-missions";
import { findOwnedPlan } from "./_utils/owned-plan";
import { type PlanContext } from "./_utils/plan-context";
import { loadPlanAtToken } from "./_utils/plan-token";
import { type PlanTool, findToolAnchorSkill, loadPlanTools } from "./_utils/plan-tools";
import { applyPathEdit } from "./path/edit-path";
import { type PlanOperationError } from "./path/plan-operations";
import { type PlanGraph } from "./path/plan-state";
import { withPlanRetry } from "./plan-conflict";
import { type PlanOperation } from "./plan-contract";
import { type PathChangeView } from "./plan-path-view-contract";
import { type PlanToolChoiceInput } from "./plan-tool-choice-contract";

export type PlanToolChoiceResult =
  | { change: PathChangeView | null; status: "applied" }
  | { status: "preparing"; writing: SetupLessonWriting }
  | { error: PlanOperationError | "unknownTool" | "retiredOperation"; status: "invalid" }
  | { status: "notFound" | "unauthorized" };

/** For logs and admin only; the apps word a tool choice from its operation. */
const TOOLS_CHANGE_NOTE = "The learner chose how to use the plan's tools.";

type ChosenTool = { setup: SetupLesson | null; tool: PlanTool };

async function findChosenTools({
  context,
  names,
}: {
  context: PlanContext;
  names: readonly string[];
}): Promise<PlanTool[] | null> {
  const { goal, items } = context;
  const planTools = await loadPlanTools({ goal, items });
  const keys = [...new Set(names.map((name) => getToolKey(name)))];
  const tools = keys.flatMap((key) => planTools.filter((tool) => tool.key === key));

  return tools.length === keys.length ? tools : null;
}

function toSetupTool({ goal, tool }: { goal: Goal; tool: PlanTool }) {
  return { name: tool.name, ownerId: tool.isPrivate ? goal.userId : null };
}

async function findSetups({
  goal,
  system,
  tools,
}: {
  goal: Goal;
  system: string;
  tools: readonly PlanTool[];
}): Promise<{ chosen: ChosenTool[]; writing: SetupLessonWriting | null }> {
  const chosen = await Promise.all(
    tools.map(async (tool) => ({
      setup: await findSetupLesson({
        ...toSetupTool({ goal, tool }),
        language: goal.language,
        system,
        tool: tool.name,
      }),
      tool,
    })),
  );

  const missing = chosen.flatMap(({ setup, tool }) => (setup ? [] : [toSetupTool({ goal, tool })]));

  const writing =
    missing.length > 0
      ? { goalId: goal.id, language: goal.language, system, tools: missing, userId: goal.userId }
      : null;

  return { chosen, writing };
}

async function chooseTools({
  goal,
  input,
  tools,
}: {
  goal: Goal;
  input: PlanToolChoiceInput;
  tools: readonly PlanTool[];
}): Promise<{ chosen: ChosenTool[]; writing: SetupLessonWriting | null }> {
  const { system } = input;

  return input.choice === "setup" && system
    ? findSetups({ goal, system, tools })
    : { chosen: tools.map((tool) => ({ setup: null, tool })), writing: null };
}

async function toOperations({
  chosen,
  graph,
  input,
}: {
  chosen: readonly ChosenTool[];
  graph: PlanGraph;
  input: PlanToolChoiceInput;
}): Promise<PlanOperation[]> {
  const setups = chosen.flatMap(({ setup, tool }) => (setup ? [{ setup, tool }] : []));

  const skills = await Promise.all(
    setups.map(async ({ setup, tool }) => ({
      area: null,
      beforeSkillId: await findToolAnchorSkill({ chapterIds: tool.chapterIds, graph }),
      lessons: 1,
      name: setup.title,
      skillId: setup.skillId,
    })),
  );

  const choices = chosen.map(({ setup, tool }) => ({
    choice: input.choice,
    name: tool.name,
    setupSkillId: setup?.skillId ?? null,
    system: input.choice === "setup" ? input.system : null,
  }));

  return [
    { kind: "setTools", tools: choices },
    ...(skills.length > 0 ? [{ kind: "addSkills" as const, skills }] : []),
  ];
}

type ToolChoiceRequest = { goalId: string; input: PlanToolChoiceInput };

/** Chosen tools are a plan edit, which can finish an onboarding mission. */
export function choosePlanTools(request: ToolChoiceRequest) {
  return withOnboardingMissions({
    done: ["applied"],
    goalId: request.goalId,
    write: () => chooseOwnedPlanTools(request),
  });
}

async function chooseOwnedPlanTools({
  goalId,
  input,
}: ToolChoiceRequest): Promise<PlanToolChoiceResult> {
  const owned = await findOwnedPlan({ goalId, timeZone: input.timeZone });

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal } = owned.context;

  return withPlanRetry(async () => {
    const context = await loadPlanAtToken(goal.id, { timeZone: input.timeZone });

    if (!context) {
      return { status: "notFound" as const };
    }

    const tools = await findChosenTools({ context, names: input.tools });

    if (!tools) {
      return { error: "unknownTool" as const, status: "invalid" as const };
    }

    const { chosen, writing } = await chooseTools({ goal: context.goal, input, tools });

    if (writing) {
      return { status: "preparing" as const, writing };
    }

    const result = await applyPathEdit({
      context,
      operations: await toOperations({ chosen, graph: context.state.graph, input }),
      reason: TOOLS_CHANGE_NOTE,
    });

    if (result.status === "invalid") {
      return result;
    }

    const change = result.status === "applied" ? result.change : null;

    trackPlanEdited({ changeKind: "setTools", goalId, userId: goal.userId });

    return { change, status: "applied" as const };
  });
}
