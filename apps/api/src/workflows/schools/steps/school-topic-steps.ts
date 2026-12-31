import { runWithAiClosed } from "@zoonk/ai/ai-lock";
import {
  type TopicBatch,
  nameOwnTopics,
  takeTopicsToName,
} from "@zoonk/core/schools/curricula/name-own-topics";

export async function takeSchoolTopicsStep(): Promise<TopicBatch[]> {
  "use step";

  return takeTopicsToName(new Date());
}

/** One call. Every way to a model is closed, and only the school's own gate opens one. */
export async function nameSchoolTopicsStep(batch: TopicBatch): Promise<void> {
  "use step";

  await runWithAiClosed(() => nameOwnTopics(batch));
}
