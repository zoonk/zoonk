import { type SentDraft } from "./lesson-draft-contract";
import { isSameContent } from "./merge-content";
import { toAnswerKey } from "./saved-answer";

type SeenScreen = SentDraft["screens"]["deleted"][number]["was"];
export type SeenAnswer = SeenScreen["answers"][number];

/** Whether two sets of answers say the same, in whatever order. */
export function areAnswersSame(left: readonly SeenAnswer[], right: readonly SeenAnswer[]): boolean {
  const [one, other] = [left, right].map((answers) =>
    answers.map(({ asked, text }) => `${toAnswerKey("", asked)}|${text}`).toSorted(),
  );

  return JSON.stringify(one) === JSON.stringify(other);
}

/** Whether a screen is still all someone saw when they deleted it. */
export function isAsSeen(now: SeenScreen, was: SeenScreen): boolean {
  return (
    isSameContent(now.content, was.content) &&
    isSameContent({ ...now.beside }, { ...was.beside }) &&
    now.pictureId === was.pictureId &&
    areAnswersSame(now.answers, was.answers)
  );
}
