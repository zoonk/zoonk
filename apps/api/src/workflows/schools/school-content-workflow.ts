import { type WritingKey } from "@zoonk/core/library/official-units/claim-writing";
import { startOnce } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { takeContentWorkStep } from "./steps/content-steps";
import { writeContentWorkflow } from "./write-content-workflow";

function toToken({ itemId, language, stage }: WritingKey): string {
  return `school-content:${itemId}:${language}:${stage ?? "everyone"}`;
}

/**
 * Claims what schools need and starts one run for each item. The runs go on after this ends, and one that's
 * already on an item is left to it.
 */
export async function schoolContentWorkflow(): Promise<{ started: number }> {
  "use workflow";

  const keys = await takeContentWorkStep();

  await settle(
    "writeContent",
    keys.map((key) => startOnce(writeContentWorkflow, [key], toToken(key))),
  );

  return { started: keys.length };
}
