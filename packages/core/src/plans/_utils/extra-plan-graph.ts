import "server-only";
import { type LearnerExamBlueprint, type Wording } from "../../library/exams/words/learner-exam";
import { withAskedExtras } from "../path/exam-extras";
import { type PlanState } from "../path/plan-state";
import { chooseExamOptionSkills, loadExamOptionSource } from "./exam-option-skills";
import { type PathContext } from "./plan-context";
import { resolveMergedSkills } from "./planner-inputs";

export async function loadExtraPlanGraph({
  context,
  read,
  state,
  wording,
}: {
  context: PathContext;
  read?: { blueprint: LearnerExamBlueprint | null };
  state: PlanState;
  wording?: Wording;
}) {
  const chosen = await chooseExamOptionSkills({
    goal: context.goal,
    graph: state.graph,
    picks: state.settings,
    readSource: () => loadExamOptionSource(context.goal, wording, read?.blueprint),
  });

  return {
    resolved: await resolveMergedSkills({
      from: read ? "shared" : undefined,
      graph: withAskedExtras(chosen, state.settings.extras),
      skippedAreas: state.settings.skippedAreas,
    }),
  };
}
