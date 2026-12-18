import { z } from "zod";
import { idSchema } from "../steps/contract/content-schemas";
import {
  type Situation,
  type SituationChoice,
  situationNameSchema,
} from "../steps/contract/simulation-content";
import { MAX_INPUTS } from "../steps/contract/situation-parts";
import { readSituationValue, sameSituationValue } from "./situation-readings";
import {
  type SituationRunContext,
  type SituationRunResult,
  completeChoices,
  runSituation,
} from "./situation-run";

const MAX_CHOICES = 12;

const situationChoiceSchema = z
  .object({
    beat: idSchema,
    inputs: z
      .record(situationNameSchema, z.number())
      .refine((inputs) => Object.keys(inputs).length <= MAX_INPUTS, { error: "Too many inputs" })
      .meta({ description: "The value given to each input of the move, by input id" }),
    move: idSchema,
  })
  .strict()
  .meta({ id: "SituationChoice" });

export const situationChoicesSchema = z
  .array(situationChoiceSchema)
  .max(MAX_CHOICES)
  .meta({ description: "One choice per beat reached, in the order played" });

type Ended = Extract<SituationRunResult, { status: "ended" }>;

/**
 * Why the learner's run ended as it did, claimed only when replay proves it. `caused`: swapping
 * that one beat's choice for the sound path's turns the bite into a safe end. `protected`: the
 * learner avoided the bite; `beat` is where the tempting path would have taken it. `unproven`: no
 * single swap changes the end, so a screen shows what changed and claims no cause.
 */
export type SituationCause =
  | { beat: string; kind: "caused"; sound: SituationChoice }
  | { beat: string; kind: "protected" }
  | { beat: string; kind: "unproven" };

/** Two choices match when they pick one move with the same value for each input, defaults included. */
function sameChoice(situation: Situation, left: SituationChoice, right: SituationChoice): boolean {
  const move = situation.beats
    .find((beat) => beat.id === left.beat)
    ?.moves.find((item) => item.id === left.move);

  if (left.beat !== right.beat || left.move !== right.move || !move) {
    return false;
  }

  return move.inputs.every(
    (input) => (left.inputs[input.id] ?? input.start) === (right.inputs[input.id] ?? input.start),
  );
}

function taggedBeat(situation: Situation): string {
  return (
    situation.paths.tempting.find((choice) => choice.tagged)?.beat ?? situation.beats[0]?.id ?? ""
  );
}

function ended(
  situation: Situation,
  choices: readonly SituationChoice[],
  context: SituationRunContext,
): Ended | null {
  const result = runSituation(situation, choices, context);
  return result.status === "ended" ? result : null;
}

export function findSituationCause(
  situation: Situation,
  choices: readonly SituationChoice[],
  context: SituationRunContext = {},
): SituationCause | null {
  const run = ended(situation, choices, context);

  if (!run) {
    return null;
  }

  if (run.outcome.kind !== "bite") {
    return { beat: taggedBeat(situation), kind: "protected" };
  }

  for (const choice of choices) {
    const sound = situation.paths.sound.find((item) => item.beat === choice.beat);

    if (sound && !sameChoice(situation, sound, choice)) {
      const swapped = completeChoices(
        situation,
        choices.map((item) => (item === choice ? sound : item)),
        situation.paths.sound,
        context,
      );

      const result = ended(situation, swapped, context);

      if (result && result.outcome.kind !== "bite") {
        return { beat: choice.beat, kind: "caused", sound };
      }
    }
  }

  return { beat: taggedBeat(situation), kind: "unproven" };
}

export function replaceSituationChoice(
  situation: Situation,
  choices: readonly SituationChoice[],
  changed: SituationChoice,
  context: SituationRunContext = {},
): SituationChoice[] {
  const preferred = [changed, ...choices.filter((choice) => choice.beat !== changed.beat)];
  return completeChoices(situation, preferred, situation.paths.sound, context);
}

const situationTwistAnswerSchema = z
  .object({
    choices: situationChoicesSchema
      .optional()
      .meta({ description: "A plan twist: the learner's moves, which the server replays" }),
    optionId: idSchema.optional().meta({ description: "A predict twist: the option picked" }),
  })
  .strict();

export type SituationTwistAnswer = z.infer<typeof situationTwistAnswerSchema>;

export const simulationStepAnswerSchema = situationTwistAnswerSchema
  .extend({ kind: z.literal("simulation") })
  .meta({
    description:
      "A situation's twist: the option picked (predict) or the moves made (plan). Only a twist screen records an answer",
  });

export type SituationTwistGrade = {
  /** Predict: the option whose value the run reads. Plan: null, since several plans pass. */
  correctOptionId: string | null;
  isCorrect: boolean;
  outcomeId: string | null;
};

/**
 * Grades a twist on the situation's seeded state with the twist's facts, never on carried values.
 * The client's moves are a claim: the server replays them. Null when the answer doesn't fit.
 */
export function gradeSituationTwist(
  situation: Situation,
  twistId: string,
  answer: SituationTwistAnswer,
): SituationTwistGrade | null {
  const twist = situation.twists.find((item) => item.id === twistId);

  if (!twist) {
    return null;
  }

  const context = { facts: twist.facts };

  if (twist.kind === "plan") {
    const run = answer.choices ? ended(situation, answer.choices, context) : null;

    return run
      ? {
          correctOptionId: null,
          isCorrect: twist.accept.includes(run.outcome.id),
          outcomeId: run.outcome.id,
        }
      : null;
  }

  const run = ended(situation, twist.choices, context);
  const value = run ? readSituationValue(situation, run.state, twist.reading) : null;

  const correct =
    value === null
      ? undefined
      : twist.options.find((option) => sameSituationValue(option.value, value));

  if (
    !correct ||
    !answer.optionId ||
    !twist.options.some((option) => option.id === answer.optionId)
  ) {
    return null;
  }

  return {
    correctOptionId: correct.id,
    isCorrect: correct.id === answer.optionId,
    outcomeId: run?.outcome.id ?? null,
  };
}
