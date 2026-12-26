import { type WritingKey } from "@zoonk/core/library/official-units/claim-writing";
import { startOnce } from "../_shared/run-token";
import { writeContentWorkflow } from "./write-content-workflow";

/** One run for each item, whoever starts it. Returns the id of the one that has it. */
export function startWriting(key: WritingKey): Promise<string> {
  const { itemId, language, stage } = key;

  return startOnce(
    writeContentWorkflow,
    [key],
    `school-content:${itemId}:${language}:${stage ?? "everyone"}`,
  );
}
