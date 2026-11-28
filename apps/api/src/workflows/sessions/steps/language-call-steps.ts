import {
  type CallWriting,
  getCallWritingKey,
} from "@zoonk/core/language/conversations/call-writing-contract";
import { listLanguageCallWritings } from "@zoonk/core/language/conversations/prepare-language-calls";
import { startOnce } from "../../_shared/run-token";
import { callContentWorkflow } from "../../calls/call-content-workflow";
import { startAll } from "../../goals/goal-outlines";

type LearnerGoal = { goalId: string; userId: string };

async function listLanguageCallWritingsStep(input: LearnerGoal): Promise<CallWriting[]> {
  "use step";

  return listLanguageCallWritings(input);
}

/** Each call is its own run on its writing's key, so a learner who taps Start follows it. */
export async function writeLanguageCalls(input: LearnerGoal): Promise<void> {
  const writings = await listLanguageCallWritingsStep(input);

  await startAll(
    writings.map((writing) =>
      startOnce(callContentWorkflow, [writing], getCallWritingKey(writing)),
    ),
  );
}
