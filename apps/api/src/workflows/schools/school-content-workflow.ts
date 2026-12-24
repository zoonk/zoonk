import { settle } from "../_shared/workflow-report";
import { startWriting } from "./start-writing";
import { takeContentWorkStep } from "./steps/content-steps";

/**
 * Claims what schools need and starts one run for each item. The runs go on after this ends, and one that's
 * already on an item is left to it.
 */
export async function schoolContentWorkflow(): Promise<{ started: number }> {
  "use workflow";

  const keys = await takeContentWorkStep();

  await settle(
    "writeContent",
    keys.map((key) => startWriting(key)),
  );

  return { started: keys.length };
}
