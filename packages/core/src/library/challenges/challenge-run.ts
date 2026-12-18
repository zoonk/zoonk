import {
  type ChallengeChoice,
  type ChallengeContent,
  type ChallengeEnding,
} from "../steps/contract/challenge-content";
import { type ChallengeStep, walkChallenge } from "./challenge-graph";

const QUALITY_SCORES: Record<ChallengeChoice["quality"], number> = {
  fair: 0.5,
  strong: 1,
  weak: 0,
};

const PASS_SCORE = 0.5;

const CHOICE_VERDICTS = {
  fair: "almost",
  strong: "correct",
  weak: "incorrect",
} as const satisfies Record<ChallengeChoice["quality"], string>;

type ChallengeChoiceVerdict = (typeof CHOICE_VERDICTS)[ChallengeChoice["quality"]];

type ChallengeResult = {
  ending: ChallengeEnding;
  isCorrect: boolean;
  score: number;
  steps: ChallengeStep[];
};

function scoreChallengeSteps(steps: readonly ChallengeStep[]): number {
  if (steps.length === 0) {
    return 0;
  }

  const total = steps.reduce((sum, step) => sum + QUALITY_SCORES[step.choice.quality], 0);
  return total / steps.length;
}

export function gradeChallengePath(
  content: ChallengeContent,
  choiceIds: readonly string[],
): ChallengeResult | null {
  const walk = walkChallenge(content, choiceIds);

  if (walk.status !== "ended") {
    return null;
  }

  const score = scoreChallengeSteps(walk.steps);

  return { ending: walk.ending, isCorrect: score >= PASS_SCORE, score, steps: walk.steps };
}

/** How the screen marks one pick: a strong choice is correct, a fair one almost, a weak one incorrect. */
export function getChallengeChoiceVerdict(choice: ChallengeChoice): ChallengeChoiceVerdict {
  return CHOICE_VERDICTS[choice.quality];
}
