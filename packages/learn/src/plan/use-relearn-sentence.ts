import { useExtracted } from "next-intl";
import { useTopicNames } from "../plan-diff/change-names";

export function useRelearnSentence() {
  const t = useExtracted();
  const topicNames = useTopicNames();

  return (topics: readonly string[]): string =>
    t(
      "{count, plural, one {{topics} is back in your plan: you missed a question on it.} other {{topics} are back in your plan: you missed questions on them.}}",
      { count: topics.length, topics: topicNames(topics) },
    );
}
