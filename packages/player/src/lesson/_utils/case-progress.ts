import { type CaseStep, getCaseProgress } from "@zoonk/core/library/simulations/chapter-case-run";
import {
  type ChapterCaseBeat,
  type ChapterCaseOutcome,
} from "@zoonk/core/library/steps/contract/chapter-case-content";
import {
  type SituationChoice,
  isCaseContent,
} from "@zoonk/core/library/steps/contract/simulation-content";
import { type LessonPlayerAnswer, type PlayableLibraryStep } from "../lesson-player-types";

type SimulationStep = Extract<PlayableLibraryStep, { kind: "simulation" }>;

export type CaseScreenStep = SimulationStep & {
  content: Extract<SimulationStep["content"], { screen: { kind: "case" } }>;
};

export type CaseProgress =
  | { stage: "intro" }
  | {
      beat: ChapterCaseBeat;
      confirmed: SituationChoice[];
      pendingMoveId: string | null;
      stage: "deciding";
      steps: CaseStep[];
    }
  | {
      confirmed: SituationChoice[];
      outcome: ChapterCaseOutcome;
      stage: "ended";
      steps: CaseStep[];
    };

export function isCaseStep(step: PlayableLibraryStep | null | undefined): step is CaseScreenStep {
  return step?.kind === "simulation" && isCaseContent(step.content);
}

function getPicks(answer: LessonPlayerAnswer | undefined): SituationChoice[] {
  return answer?.kind === "simulation" ? (answer.choices ?? []) : [];
}

/** `shown` counts the intro and each confirmed decision, so 0 is the intro. */
export function getCaseScreenProgress({
  answer,
  shown,
  step,
}: {
  answer: LessonPlayerAnswer | undefined;
  shown: number;
  step: CaseScreenStep;
}): CaseProgress {
  if (shown === 0) {
    return { stage: "intro" };
  }

  const picks = getPicks(answer);
  const confirmed = picks.slice(0, shown - 1);
  const progress = getCaseProgress(step.content.case, confirmed);

  if (progress.status === "ended") {
    return { confirmed, outcome: progress.outcome, stage: "ended", steps: progress.steps };
  }

  if (progress.status === "invalid") {
    return { stage: "intro" };
  }

  const pending = picks[shown - 1];
  const isOnScreen = pending?.beat === progress.beat.id;

  return {
    beat: progress.beat,
    confirmed,
    pendingMoveId: pending && isOnScreen ? pending.move : null,
    stage: "deciding",
    steps: progress.steps,
  };
}

export function pickCaseMove({
  beat,
  confirmed,
  moveId,
}: {
  beat: string;
  confirmed: readonly SituationChoice[];
  moveId: string | null;
}): LessonPlayerAnswer | null {
  const choices = moveId ? [...confirmed, { beat, inputs: {}, move: moveId }] : [...confirmed];
  return choices.length > 0 ? { choices, kind: "simulation" } : null;
}
