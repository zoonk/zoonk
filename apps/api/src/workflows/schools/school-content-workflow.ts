import { settle } from "../_shared/workflow-report";
import { startWriting } from "./start-writing";
import { takeContentWorkStep, translateHomeIdeaStep } from "./steps/content-steps";

/**
 * Claims what schools need and starts one run for each item. The runs go on after this ends, and one that's
 * already on an item is left to it. What goes home is put in the languages families read.
 */
export async function schoolContentWorkflow(): Promise<{ started: number }> {
  "use workflow";

  const { home, runs } = await takeContentWorkStep();

  await Promise.all([
    settle(
      "writeContent",
      runs.map((key) => startWriting(key)),
    ),
    settle(
      "translateHomeIdea",
      home.map((translation) => translateHomeIdeaStep(translation)),
    ),
  ]);

  return { started: runs.length };
}
