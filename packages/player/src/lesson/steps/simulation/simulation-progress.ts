import {
  findSituationCause,
  replaceSituationChoice,
} from "@zoonk/core/library/simulations/situation-replay";
import {
  type SituationRunContext,
  type SituationRunResult,
  runSituation,
} from "@zoonk/core/library/simulations/situation-run";
import {
  type SimulationContent,
  type Situation,
  type SituationBeat,
  type SituationChoice,
} from "@zoonk/core/library/steps/contract/simulation-content";
import { type SituationContexts } from "../../lesson-player-state";
import { type LessonPlayerAnswer, type PlayableLibraryStep } from "../../lesson-player-types";

export type SimulationStep = Extract<PlayableLibraryStep, { kind: "simulation" }>;
type Ended = Extract<SituationRunResult, { status: "ended" }>;
export type Carried = Pick<SituationRunContext, "pending" | "starts">;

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

export function carriedIn(contexts: SituationContexts, situation: Situation): Carried {
  return contexts[situation.id] ?? {};
}

export function answerChoices(answer: LessonPlayerAnswer | undefined): SituationChoice[] {
  return answer?.kind === "simulation" ? (answer.choices ?? []) : [];
}

export function getRunProgress({
  answer,
  carried,
  confirmed,
  step,
}: {
  answer: LessonPlayerAnswer | undefined;
  carried: Carried;
  confirmed: number;
  step: SimulationStep;
}): RunProgress {
  const { situation } = step.content;
  const choices = answerChoices(answer);
  const played = choices.slice(0, confirmed);
  const result = runSituation(situation, played, carried);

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

export function pickRunChoice(
  played: SituationChoice[],
  choice: SituationChoice,
): LessonPlayerAnswer {
  return { choices: [...played, choice], kind: "simulation" };
}

/** Without a run of the learner's own, the way back opens on the tempting path. */
export function learnerRun({
  answers,
  carried,
  revealed,
  saved,
  situation,
  steps,
}: {
  answers: Readonly<Record<string, LessonPlayerAnswer | undefined>>;
  carried: Carried;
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

  const ended = (choices: SituationChoice[]) =>
    runSituation(situation, choices, carried).status === "ended";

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

/** What the way back shows: the learner's change, else the one they kept before, else their move. */
export function getShownWayBack({
  answer,
  before,
  carried,
  saved,
  situation,
}: {
  answer: LessonPlayerAnswer | undefined;
  before: SituationChoice[];
  carried: Carried;
  saved: SituationChoice[] | undefined;
  situation: Situation;
}): WayBack | null {
  const edited = answerChoices(answer);
  const kept = edited.length > 0 ? edited : (saved ?? []);
  const first = getWayBack({ before, carried, changed: null, situation });
  const changed = kept.find((choice) => choice.beat === first?.beat.id) ?? null;
  return getWayBack({ before, carried, changed, situation });
}

/**
 * A run keeps the inputs it hides at their start, so the same moves as the decision the world kept
 * (with a way back's amount, say) are no new decision.
 */
export function isKeptDecision({
  kept,
  played,
  situation,
}: {
  kept: readonly SituationChoice[] | undefined;
  played: readonly SituationChoice[];
  situation: Situation;
}): boolean {
  return (
    kept?.length === played.length &&
    played.every((choice, index) => {
      const other = kept[index];
      const beat = situation.beats.find((item) => item.id === choice.beat);
      const move = beat?.moves.find((item) => item.id === choice.move);

      return (
        other?.beat === choice.beat &&
        other.move === choice.move &&
        (move?.inputs ?? [])
          .filter((input) => input.inRun)
          .every(
            (input) =>
              (other.inputs[input.id] ?? input.start) === (choice.inputs[input.id] ?? input.start),
          )
      );
    })
  );
}

export function getWayBack({
  before,
  carried,
  changed,
  situation,
}: {
  before: SituationChoice[];
  carried: Carried;
  changed: SituationChoice | null;
  situation: Situation;
}): WayBack | null {
  const context = carried;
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
