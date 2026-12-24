import { type GivenQuestion } from "../work/assignment-content";
import { type TalliedAnswer } from "./tally-test";
import { type TestRules } from "./test-rules";

/** A key of ours we found wrong once the term was closed, with whose score would move. */
export function showFound({
  all,
  question: { id, points },
  rules,
  students,
}: {
  all: readonly TalliedAnswer[];
  question: GivenQuestion;
  rules: TestRules;
  students: readonly { enrollmentId: string; name: { short: string } }[];
}) {
  const found = rules.found.find(({ questionId }) => questionId === id);

  if (!found) {
    return null;
  }

  // Everyone gets the points of a question whose key was wrong, so whoever missed any moves up.
  const lost = new Set(
    all.flatMap((answer) =>
      answer.questionId === id && (answer.points ?? 0) < points ? [answer.enrollmentId] : [],
    ),
  );

  return {
    moves: students.flatMap(({ enrollmentId, name }) =>
      lost.has(enrollmentId) ? [name.short] : [],
    ),
    right: found.right,
  };
}
