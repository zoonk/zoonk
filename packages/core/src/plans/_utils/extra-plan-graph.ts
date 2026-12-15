import "server-only";
import { type Wording } from "../../library/exams/words/learner-exam";
import { withAskedExtras } from "../path/exam-extras";
import { type PlanState } from "../path/plan-state";
import { chooseExamOptionSkills, loadExamOptionSource } from "./exam-option-skills";
import { type PlanContext } from "./plan-context";
import { resolveMergedSkills } from "./planner-inputs";

export async function loadExtraPlanGraph({
  context,
  state,
  wording,
}: {
  context: PlanContext;
  state: PlanState;
  wording?: Wording;
}) {
  const chosen = await chooseExamOptionSkills({
    goal: context.goal,
    graph: state.graph,
    picks: state.settings,
    readSource: () => loadExamOptionSource(context.goal, wording),
  });

  return {
    resolved: await resolveMergedSkills({
      graph: withAskedExtras(chosen, state.settings.extras),
      skippedAreas: state.settings.skippedAreas,
    }),
  };
}
