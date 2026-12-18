import { carriedStarts } from "@zoonk/core/library/simulations/situation-carry";
import {
  findSituationCause,
  replaceSituationChoice,
} from "@zoonk/core/library/simulations/situation-replay";
import {
  type SituationRunResult,
  runSituation,
} from "@zoonk/core/library/simulations/situation-run";
import {
  type SimulationContent,
  type Situation,
  type SituationBeat,
  type SituationChoice,
} from "@zoonk/core/library/steps/contract/simulation-content";
import { type LessonPlayerAnswer, type PlayableLibraryStep } from "../../lesson-player-types";

export type SimulationStep = Extract<PlayableLibraryStep, { kind: "simulation" }>;
type Ended = Extract<SituationRunResult, { status: "ended" }>;

export type RunProgress =
  | {
      beat: SituationBeat;
      pending: SituationChoice | null;
      played: SituationChoice[];
      stage: "deciding";
    }
  | { played: SituationChoice[]; run: Ended; stage: "consequence" };

export function isSimulationStep(
  step: PlayableLibraryStep | null | undefined,
): step is SimulationStep {
  return step?.kind === "simulation";
}

function screenOf(step: SimulationStep): SimulationContent["screen"]["kind"] {
  return step.content.screen.kind;
}

export function answerChoices(answer: LessonPlayerAnswer | undefined): SituationChoice[] {
  return answer?.kind === "simulation" ? (answer.choices ?? []) : [];
}

/** Each run starts from the learner's carried world, or its seed when they have none. */
export function startsFor(
  situation: Situation,
  world: Readonly<Record<string, number>> | undefined,
) {
  return carriedStarts(situation, world ?? {});
}

/** The run screen: deciding at the next beat (with the move picked so far), or its consequence. */
export function getRunProgress({
  answer,
  confirmed,
  starts,
  step,
}: {
  answer: LessonPlayerAnswer | undefined;
  confirmed: number;
  starts: Record<string, number>;
  step: SimulationStep;
}): RunProgress {
  const { situation } = step.content;
  const choices = answerChoices(answer);
  const played = choices.slice(0, confirmed);
  const result = runSituation(situation, played, { starts });

  if (result.status === "ended") {
    return { played, run: result, stage: "consequence" };
  }

  if (result.status === "awaiting") {
    return { beat: result.beat, pending: choices[confirmed] ?? null, played, stage: "deciding" };
  }

  const [first] = situation.beats;

  if (!first) {
    throw new Error("A situation has at least one beat");
  }

  return { beat: first, pending: null, played: [], stage: "deciding" };
}

/** The answer after picking a move (or changing its inputs) at the beat being decided. */
export function pickRunChoice(
  played: SituationChoice[],
  choice: SituationChoice,
): LessonPlayerAnswer {
  return { choices: [...played, choice], kind: "simulation" };
}

/** The learner's own run of this situation in the lesson, else the tempting path it opens on. */
export function learnerRun({
  answers,
  revealed,
  saved,
  situation,
  steps,
}: {
  answers: Readonly<Record<string, LessonPlayerAnswer | undefined>>;
  revealed: Readonly<Record<string, number | undefined>>;
  saved: Readonly<Record<string, SituationChoice[] | undefined>>;
  situation: Situation;
  steps: readonly PlayableLibraryStep[];
}): SituationChoice[] {
  const runStep = steps.find(
    (item): item is SimulationStep =>
      isSimulationStep(item) &&
      screenOf(item) === "run" &&
      item.content.situation.id === situation.id,
  );

  const played = runStep
    ? answerChoices(answers[runStep.id]).slice(0, revealed[runStep.id] ?? 0)
    : [];

  const ended = (choices: SituationChoice[]) => runSituation(situation, choices).status === "ended";

  if (played.length > 0 && ended(played)) {
    return played;
  }

  const kept = runStep ? saved[runStep.id] : undefined;

  return kept && ended(kept)
    ? kept
    : situation.paths.tempting.map(({ beat, inputs, move }) => ({ beat, inputs, move }));
}

export type WayBack = {
  before: Ended;
  beat: SituationBeat;
  claim: "caused" | "protected" | "unproven";
  /** The cause is an input of the move the learner kept, so only that input changes. */
  fixedMove: boolean;
  now: Ended | null;
  nowChoices: SituationChoice[];
  selected: SituationChoice;
};

/** The way back: the causal beat of the learner's run, the run as it was, and as it is now. */
export function getWayBack({
  before,
  changed,
  starts,
  situation,
}: {
  before: SituationChoice[];
  changed: SituationChoice | null;
  starts: Record<string, number>;
  situation: Situation;
}): WayBack | null {
  const context = { starts };
  const first = runSituation(situation, before, context);
  const cause = findSituationCause(situation, before, context);
  const beat = situation.beats.find((item) => item.id === cause?.beat);

  if (first.status !== "ended" || !cause || !beat) {
    return null;
  }

  const own = before.find((choice) => choice.beat === beat.id);
  const selected = changed ?? own ?? { beat: beat.id, inputs: {}, move: beat.moves[0]?.id ?? "" };
  const fixedMove = cause.kind === "caused" && cause.sound.move === own?.move;
  const nowChoices = replaceSituationChoice(situation, before, selected, context);
  const now = runSituation(situation, nowChoices, context);

  return {
    beat,
    before: first,
    claim: cause.kind,
    fixedMove,
    now: now.status === "ended" ? now : null,
    nowChoices,
    selected,
  };
}
