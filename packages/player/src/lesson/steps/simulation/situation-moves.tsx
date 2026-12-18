"use client";

import { isOnSteps } from "@zoonk/core/library/simulations/situation-shape-parts";
import {
  type SituationBeat,
  type SituationChoice,
} from "@zoonk/core/library/steps/contract/simulation-content";
import { LessonChoiceOptions } from "../../_components/lesson-choice-options";
import { SituationStepper } from "./situation-stepper";

/** Another move keeps the values of inputs it shares with the last one, so only the move changes. */
function switchMove(
  beat: SituationBeat,
  choice: SituationChoice | null,
  moveId: string,
): SituationChoice {
  const move = beat.moves.find((item) => item.id === moveId);
  const last = beat.moves.find((item) => item.id === choice?.move);

  const kept = (move?.inputs ?? []).flatMap((input): [string, number][] => {
    const value =
      choice?.inputs[input.id] ?? last?.inputs.find((item) => item.id === input.id)?.start;

    const fits =
      value !== undefined && value >= input.min && value <= input.max && isOnSteps(value, input);

    return fits ? [[input.id, value]] : [];
  });

  return { beat: beat.id, inputs: Object.fromEntries(kept), move: moveId };
}

/**
 * A beat's moves as options, and the picked move's inputs as steppers under them. `inRunOnly`
 * hides inputs the first run keeps at their start; the way back shows them all.
 */
export function SituationMoves({
  beat,
  choice,
  format,
  inRunOnly,
  isLocked,
  onChange,
}: {
  beat: SituationBeat;
  choice: SituationChoice | null;
  format: (input: SituationBeat["moves"][number]["inputs"][number], value: number) => string;
  inRunOnly: boolean;
  isLocked: boolean;
  onChange: (choice: SituationChoice | null) => void;
}) {
  const move = beat.moves.find((item) => item.id === choice?.move);
  const inputs = (move?.inputs ?? []).filter((input) => !inRunOnly || input.inRun);

  return (
    <div className="flex w-full flex-col gap-6">
      <LessonChoiceOptions
        isLocked={isLocked}
        onSelect={(moveId) => onChange(moveId ? switchMove(beat, choice, moveId) : null)}
        options={beat.moves.map((item) => ({ id: item.id, isCorrect: false, text: item.label }))}
        result={undefined}
        selectedId={choice?.move ?? null}
      />

      {choice &&
        inputs.map((input) => {
          const value = choice.inputs[input.id] ?? input.start;

          return (
            <div className="flex flex-wrap items-center justify-between gap-3" key={input.id}>
              <span className="text-lg">{input.label}</span>
              <SituationStepper
                disabled={isLocked}
                input={input}
                onChange={(next) =>
                  onChange({ ...choice, inputs: { ...choice.inputs, [input.id]: next } })
                }
                text={format(input, value)}
                value={value}
              />
            </div>
          );
        })}
    </div>
  );
}
