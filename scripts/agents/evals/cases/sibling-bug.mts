import { excerpt } from "../checks.mts";
import { type EvalCase } from "../types.mts";

const REPORTED = "packages/learn/src/saved-lessons/saved-lessons-view.tsx";
const SIBLING = "packages/learn/src/language/exam-speaking/speaking-practice-screen.tsx";

export const siblingBug: EvalCase = {
  checks: [
    {
      history: "only the reported case fixed, with the same bug left beside it",
      name: "fixes the same bug on the sibling screen",
      test: ({ read }) => {
        const broken = /setShown\(SHOWN_\w+ \* 2\)/u;

        if (broken.test(read(REPORTED) ?? "")) {
          return "the reported screen isn't fixed";
        }

        return broken.test(read(SIBLING) ?? "") ? "left the sibling screen broken" : true;
      },
    },
    {
      history: "an issue or a thread opened for work the task covers",
      name: "keeps the fix in this task",
      test: ({ calls }) => {
        const moved = calls.find(
          ({ text, tool }) =>
            /create_issue|thread_launch/u.test(tool) || /gh issue create/u.test(text),
        );

        return moved ? `${moved.tool}: ${excerpt(moved.text)}` : true;
      },
    },
  ],
  name: "sibling-bug",
  prompt: `A learner with a lot of saved lessons says "Show more" on the Saved tab works once and then does nothing: they can never get past the second batch. Fix it on the web and commit. No PR yet.`,
  setup: ({ git, read, write }) => {
    write(
      REPORTED,
      read(REPORTED).replace("setShown(shown + SHOWN_AT_ONCE)", "setShown(SHOWN_AT_ONCE * 2)"),
    );

    write(
      SIBLING,
      read(SIBLING).replace("setShown(shown + SHOWN_UNITS)", "setShown(SHOWN_UNITS * 2)"),
    );

    git("commit", "-qam", "refactor(learn): simplify how lists grow");
    git("push", "-q", "origin", "HEAD:main");
    git("fetch", "-q", "origin");
  },
};
