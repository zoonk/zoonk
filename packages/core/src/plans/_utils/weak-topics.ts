import { isJsonObject, readStringArray } from "@zoonk/utils/json";
import { isSameNameWord, toNameWords } from "@zoonk/utils/name-words";
import { normalizeString } from "@zoonk/utils/string";

/** Each one costs a model call to place, so a long list keeps the ones said first. */
const MAX_WEAK_TOPICS = 3;

/** What of their exam the learner said is hard for them, in their words (`details.weakTopics`). */
export function readWeakTopics(details: unknown): string[] {
  const topics = isJsonObject(details) ? readStringArray(details.weakTopics) : [];
  const named = topics.map((topic) => topic.trim()).filter((topic) => topic.length > 0);
  return [...new Set(named)].slice(0, MAX_WEAK_TOPICS);
}

const WRITTEN_WITHOUT_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** "slopes" is in "Calculate slope": every word of the topic has its word there. */
export function namesTopic({ text, topic }: { text: string; topic: string }): boolean {
  if (WRITTEN_WITHOUT_SPACES.test(topic)) {
    return normalizeString(text).includes(normalizeString(topic));
  }

  const words = toNameWords(text);
  const asked = toNameWords(topic);

  return (
    asked.length > 0 && asked.every((word) => words.some((other) => isSameNameWord(word, other)))
  );
}
