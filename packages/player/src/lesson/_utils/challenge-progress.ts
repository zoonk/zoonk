import {
  type ChallengeStep,
  type ChallengeWalk,
  countChallengeDecisions,
  walkChallenge,
} from "@zoonk/core/library/challenges/challenge-graph";
import { getChallengeChoiceVerdict } from "@zoonk/core/library/challenges/challenge-run";
import { type TaskSegment } from "@zoonk/learn/_components/task-header";
import { type LessonPlayerState } from "../lesson-player-state";
import { type LessonPlayerAnswer, type PlayableLibraryStep } from "../lesson-player-types";

type ChallengeLibraryStep = Extract<PlayableLibraryStep, { kind: "challenge" }>;
type ChallengeContent = ChallengeLibraryStep["content"];
type ChallengePanel = ChallengeContent["panels"][number];
type DecidingWalk = Extract<ChallengeWalk, { status: "deciding" }>;
type EndedWalk = Extract<ChallengeWalk, { status: "ended" }>;

/**
 * The screen a case shows. Its counter counts screens: 0 is the intro, 2k−1 decision k and 2k what
 * decision k's pick caused; once graded, 2n+1 is the ending of a path of n decisions. `reached` is
 * the furthest screen, so its picks are the confirmed ones; Back shows earlier screens read-only.
 */
export type ChallengeScreen =
  | { confirmed: string[]; stage: "intro" }
  | {
      confirmed: string[];
      /** A decision already confirmed, shown again by Back: its pick is locked and marked. */
      locked: boolean;
      panels: ChallengePanel[];
      pendingChoiceId: string | null;
      stage: "decide";
      walk: DecidingWalk;
    }
  | { confirmed: string[]; isLast: boolean; stage: "result"; step: ChallengeStep }
  | { confirmed: string[]; panels: ChallengePanel[]; stage: "ending"; walk: EndedWalk };

function getPicks(answer: LessonPlayerAnswer | undefined): string[] {
  return answer?.kind === "challenge" ? answer.choiceIds : [];
}

/** Decision 1 shows the case's starting figures; a later one only what the pick before it revealed. */
function getRevealedPanels(content: ChallengeContent, steps: ChallengeStep[]): ChallengePanel[] {
  const previous = steps.at(-1);

  if (!previous) {
    return content.panels;
  }

  const panel = previous.choice.timeJump?.panel;
  return panel ? [panel] : [];
}

/** The ending shows the figures the case ended on: the last ones a pick revealed, else the starting ones. */
function getEndingPanels(content: ChallengeContent, steps: ChallengeStep[]): ChallengePanel[] {
  const panel = steps.findLast((step) => step.choice.timeJump?.panel)?.choice.timeJump?.panel;
  return panel ? [panel] : content.panels;
}

function getDecideScreen({
  confirmed,
  content,
  decision,
  picks,
}: {
  confirmed: string[];
  content: ChallengeContent;
  decision: number;
  picks: string[];
}): ChallengeScreen {
  const walk = walkChallenge(content, confirmed.slice(0, decision - 1));

  if (walk.status === "ended") {
    return { confirmed, panels: getEndingPanels(content, walk.steps), stage: "ending", walk };
  }

  if (walk.status === "invalid") {
    return { confirmed, stage: "intro" };
  }

  const pending = picks[decision - 1];
  const isOnScreen = walk.node.choices.some((choice) => choice.id === pending);

  return {
    confirmed,
    locked: decision <= confirmed.length,
    panels: getRevealedPanels(content, walk.steps),
    pendingChoiceId: pending && isOnScreen ? pending : null,
    stage: "decide",
    walk,
  };
}

function getResultScreen({
  confirmed,
  content,
  decision,
}: {
  confirmed: string[];
  content: ChallengeContent;
  decision: number;
}): ChallengeScreen {
  const walk = walkChallenge(content, confirmed.slice(0, decision));
  const step = walk.status === "invalid" ? undefined : walk.steps[decision - 1];

  return step
    ? { confirmed, isLast: walk.status === "ended", stage: "result", step }
    : { confirmed, stage: "intro" };
}

export function getChallengeScreen({
  answer,
  back = 0,
  reached,
  step,
}: {
  answer: LessonPlayerAnswer | undefined;
  back?: number;
  reached: number;
  step: ChallengeLibraryStep;
}): ChallengeScreen {
  const picks = getPicks(answer);
  const confirmed = picks.slice(0, Math.floor(reached / 2));
  const view = Math.max(0, reached - back);

  if (view === 0 || walkChallenge(step.content, confirmed).status === "invalid") {
    return { confirmed: view === 0 ? confirmed : [], stage: "intro" };
  }

  const decision = Math.ceil(view / 2);
  const input = { confirmed, content: step.content, decision };

  return view % 2 === 1 ? getDecideScreen({ ...input, picks }) : getResultScreen(input);
}

/** The case's screen in view in the lesson's state. */
export function getChallengeScreenIn(
  state: LessonPlayerState,
  step: ChallengeLibraryStep,
): ChallengeScreen {
  return getChallengeScreen({
    answer: state.answers[step.id],
    back: state.challengeBack,
    reached: state.revealed[step.id] ?? 0,
    step,
  });
}

/** Where a case opens again: the last result once picks were confirmed, the first decision before. */
export function getConfirmedScreen(confirmed: number): number {
  return confirmed === 0 ? 1 : confirmed * 2;
}

/** A graded case opens on its ending. */
export function getEndingScreen(confirmed: number): number {
  return confirmed * 2 + 1;
}

export function pickChallengeChoice({
  choiceId,
  confirmed,
}: {
  choiceId: string | null;
  confirmed: readonly string[];
}): LessonPlayerAnswer | null {
  const choiceIds = choiceId ? [...confirmed, choiceId] : [...confirmed];
  return choiceIds.length > 0 ? { choiceIds, kind: "challenge" } : null;
}

const VERDICT_SEGMENTS = {
  almost: "almost",
  correct: "right",
  incorrect: "wrong",
} as const satisfies Record<ReturnType<typeof getChallengeChoiceVerdict>, TaskSegment>;

/**
 * One segment per decision, each confirmed one in its verdict's color, counted against the longest
 * way on from where the picks lead, since the learner doesn't know which path they'll take.
 */
export function getChallengeSegments(
  state: LessonPlayerState,
  step: ChallengeLibraryStep,
): TaskSegment[] {
  const reached = state.revealed[step.id] ?? 0;
  const { confirmed } = getChallengeScreen({ answer: state.answers[step.id], reached, step });
  const walk = walkChallenge(step.content, confirmed);
  const steps = walk.status === "invalid" ? [] : walk.steps;
  const total = countChallengeDecisions(step.content, confirmed);
  const deciding = reached % 2 === 1 && walk.status === "deciding";

  return Array.from({ length: total }, (_, index): TaskSegment => {
    const made = steps[index];

    if (made) {
      return VERDICT_SEGMENTS[getChallengeChoiceVerdict(made.choice)];
    }

    return deciding && index === steps.length ? "current" : "ahead";
  });
}
