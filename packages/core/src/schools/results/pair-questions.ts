import { isDeepStrictEqual } from "node:util";
import { type GivenQuestion } from "../work/assignment-content";
import { toJson } from "../work/to-json";

/** One question two tests asked, by its id in each. */
export type AskedTwice = { before: string; now: string; skillId: string | null };

/** The bank's, else the first test's that asked it. */
const getSource = ({ id, itemId, originalId }: GivenQuestion) => itemId ?? originalId ?? id;

/** What a student reads and what's right, whatever order the choices are in. */
function whatItAsks({ content, format, language, picture, set }: GivenQuestion) {
  const asked =
    "options" in content
      ? {
          ...content,
          options: content.options
            .map(({ isCorrect, text }) => ({ isCorrect, text }))
            .toSorted((a, b) => a.text.localeCompare(b.text)),
        }
      : content;

  return toJson({ asked, format, language, picture, set });
}

/**
 * The questions two tests both asked. Only from these can one be said to have gone better: other questions on the
 * same skill may be harder. One whose words or key changed since is another question, and one nobody knows the
 * answer to says nothing.
 */
export function pairQuestions({
  before,
  now,
}: {
  before: readonly GivenQuestion[];
  now: readonly GivenQuestion[];
}): AskedTwice[] {
  const earlier = new Map(before.map((question) => [getSource(question), question]));

  return now.flatMap((question) => {
    const same = earlier.get(getSource(question));

    return same &&
      !question.hasNoKey &&
      !same.hasNoKey &&
      isDeepStrictEqual(whatItAsks(question), whatItAsks(same))
      ? [{ before: same.id, now: question.id, skillId: question.skillId }]
      : [];
  });
}
