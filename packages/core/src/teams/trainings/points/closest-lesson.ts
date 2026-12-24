import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { toTerms } from "../../../library/sources/material-pages";
import { readLessonTexts } from "./lesson-text";

/** The lesson that shares the most words with a rule, and the last one when none shares any. */
export async function findClosestLesson(
  db: TransactionClient,
  { lessons, words }: { lessons: readonly { id: string }[]; words: string },
): Promise<string> {
  const terms = toTerms(words);

  const texts = await readLessonTexts(
    db,
    lessons.map(({ id }) => id),
  );

  const [closest] = texts
    .map(({ id, text, title }) => {
      const said = toTerms(`${title} ${text}`);
      return { id, shared: [...terms].filter((term) => said.has(term)).length };
    })
    .filter(({ shared }) => shared > 0)
    .toSorted((one, other) => other.shared - one.shared);

  const lessonId = closest?.id ?? lessons.at(-1)?.id;

  if (!lessonId) {
    throw new Error("A rule needs a lesson to go in.");
  }

  return lessonId;
}
