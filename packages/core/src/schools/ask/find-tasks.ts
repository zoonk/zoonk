import { NO_SPACE_SCRIPT } from "@zoonk/utils/string";
import { type Typed, isWordDone } from "./read-typed";
import { matchWord, toWords } from "./words";

/** `words` are the ones people use when they look for it. Its label may say it another way. */
type Task = { label: string; words: string };

export type FoundTask<One extends Task> = {
  task: One;
  /** Which of the typed words led to it. */
  used: number[];
};

/** Below this part of the best score, one shares only a common word with what was typed. */
const WORTH_SHOWING = 0.6;
const SAYS_ITS_NAME = 100;
/** "Attendance" is the page of that name before one that also has something to do with it. */
const IN_ITS_NAME = 2;
/** "do", "is" and "to" say nothing about what somebody wants, in any language with spaces. */
const SMALL = 2;

/**
 * What somebody wants to do, in their words, the likeliest first: "how do I print report cards?", "a student
 * lost her card". A word few tasks have says more than one many have, and one none has says nothing.
 */
export function findTasks<One extends Task>({
  tasks,
  typed,
  without = [],
}: {
  tasks: readonly One[];
  typed: Typed;
  /** Words that already said something else, such as a class. */
  without?: readonly number[];
}): FoundTask<One>[] {
  const left = typed.words
    .map((word, at) => ({ at, isDone: isWordDone({ at, typed }), word }))
    .filter(({ at }) => !without.includes(at));

  if (left.length === 0) {
    return [];
  }

  const matched = tasks.map((task) => {
    const own = [...new Set(toWords(task.words))];
    const label = toWords(task.label);

    const best = (words: readonly string[], { isDone, word }: (typeof left)[number]) =>
      Math.max(0, ...words.map((one) => matchWord({ isDone, typed: word, word: one })));

    const says = ({ word }: (typeof left)[number]) =>
      word.length > SMALL || NO_SPACE_SCRIPT.test(word);

    return {
      isItsName: left.every((word) => best(label, word) > 0),
      scores: left.map((word) =>
        says(word) ? best(own, word) * (best(label, word) > 0 ? IN_ITS_NAME : 1) : 0,
      ),
      task,
    };
  });

  const rarity = left.map((_, index) => {
    const having = matched.filter(({ scores }) => (scores[index] ?? 0) > 0).length;
    return Math.log(1 + tasks.length / (1 + having));
  });

  const ranked = matched
    .map(({ isItsName, scores, task }) => ({
      score:
        scores.reduce((sum, score, index) => sum + score * (rarity[index] ?? 0), 0) +
        (isItsName ? SAYS_ITS_NAME : 0),
      task,
      used: left.filter((_, index) => isItsName || (scores[index] ?? 0) > 0).map(({ at }) => at),
    }))
    .toSorted((a, b) => b.score - a.score);

  const top = ranked[0]?.score ?? 0;

  return ranked
    .filter(({ score }) => score > 0 && score >= top * WORTH_SHOWING)
    .map(({ task, used }) => ({ task, used }));
}
