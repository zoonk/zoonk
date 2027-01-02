import {
  focusWeakTopics,
  listOwedWeakTopics,
  placeWeakTopic,
} from "@zoonk/core/plans/focus-weak-topics";

export async function listOwedWeakTopicsStep(goalId: string): Promise<string[]> {
  "use step";

  return listOwedWeakTopics(goalId);
}

export async function placeWeakTopicStep(input: Parameters<typeof placeWeakTopic>[0]) {
  "use step";

  return placeWeakTopic(input);
}

export async function focusWeakTopicsStep(
  input: Parameters<typeof focusWeakTopics>[0],
): Promise<void> {
  "use step";

  await focusWeakTopics(input);
}
