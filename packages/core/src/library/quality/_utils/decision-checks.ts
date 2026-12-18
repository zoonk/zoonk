import { getDecisionProblems, toFallbackGuess } from "../../steps/situation-steps";
import { type DrawnLesson } from "../drawn-screens";

type DecisionCheckProblem = {
  code: "consequence" | "situationFallback";
  problem: string;
  screen: number;
};

/**
 * A decision whose consequences can't be proved goes to the fix round; after it, the learner still
 * gets the move as a guess, and the fallback is recorded.
 */
export function checkDecisions({
  allowFallback,
  lesson,
  quotedOnly,
}: {
  allowFallback: boolean;
  lesson: DrawnLesson;
  quotedOnly: boolean;
}): { lesson: DrawnLesson; problems: DecisionCheckProblem[] } {
  const problems: DecisionCheckProblem[] = [];

  const screens = lesson.screens.map((screen, index) => {
    if (screen.kind !== "decision") {
      return screen;
    }

    const found = getDecisionProblems({ lesson, quotedOnly, screen });

    if (found.length === 0) {
      return screen;
    }

    if (!allowFallback) {
      problems.push(
        ...found.map(({ problem }) => ({ code: "consequence" as const, problem, screen: index })),
      );

      return screen;
    }

    problems.push({
      code: "situationFallback",
      problem: `Shown as a guess: ${found.map(({ problem }) => problem).join(" ")}`,
      screen: index,
    });

    return toFallbackGuess(screen);
  });

  return { lesson: { ...lesson, screens }, problems };
}
