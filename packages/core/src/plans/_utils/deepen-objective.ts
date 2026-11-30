import { toStems, toTopicKey } from "../../library/exams/topic-key";

export function matchesObjective({ objective, text }: { objective: string; text: string | null }) {
  if (!text) {
    return false;
  }

  const required = toStems(objective);
  const present = new Set(toStems(text));

  return required.length > 0
    ? required.every((stem) => present.has(stem))
    : toTopicKey(text) === toTopicKey(objective);
}
