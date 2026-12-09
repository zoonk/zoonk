import "server-only";
import { withAskedExtras } from "../path/exam-extras";
import { type PlanState } from "../path/plan-state";
import { chooseExamOptionSkills } from "./exam-option-skills";
import { type PlanContext } from "./plan-context";
import { resolveMergedSkills } from "./planner-inputs";

export async function loadExtraPlanGraph({
  context,
  readExamOptionSource,
  state,
}: {
  context: PlanContext;
  readExamOptionSource?: Parameters<typeof chooseExamOptionSkills>[0]["readSource"];
  state: PlanState;
}) {
  const chosen = await chooseExamOptionSkills({
    goal: context.goal,
    graph: state.graph,
    picks: state.settings,
    readSource: readExamOptionSource,
  });

  return { resolved: await resolveMergedSkills(withAskedExtras(chosen, state.settings.extras)) };
}
