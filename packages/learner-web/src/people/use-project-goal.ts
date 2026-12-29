import { useExtracted } from "next-intl";

/** Their work is the example the plan starts from, so its line goes too. */
export function useProjectGoal() {
  const t = useExtracted();

  return ({ line, title }: { line: string | null; title: string }): string =>
    line
      ? t({
          description:
            "The goal somebody's plan starts from, in the learner's own voice: to do work like somebody else's. {title} and {line} are that work's title and one line about it.",
          message: "Learn to do something like “{title}”: {line}",
          values: { line, title },
        })
      : t({
          description:
            "The goal somebody's plan starts from, in the learner's own voice: to do work like somebody else's. {title} is that work's title.",
          message: "Learn to do something like “{title}”",
          values: { title },
        });
}
