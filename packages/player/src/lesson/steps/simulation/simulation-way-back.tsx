"use client";

import { type SituationChoice } from "@zoonk/core/library/steps/contract/simulation-content";
import {
  PlayerChoiceScene,
  PlayerChoiceScenePrompt,
} from "../../../components/player-choice-scene";
import { LessonQuestion } from "../../_components/lesson-step-text";
import { useLessonPlayer } from "../../lesson-player-context";
import { type LessonStepViewProps } from "../lesson-step-view-props";
import {
  type SimulationStep,
  answerChoices,
  getWayBack,
  learnerRun,
  startsFor,
} from "./simulation-progress";
import { SituationCompare } from "./situation-compare";
import { useSituationHost, useWorldValues } from "./situation-host";
import { SituationMoves } from "./situation-moves";
import { SituationStepper } from "./situation-stepper";
import { useSituationWords } from "./use-situation-words";

/**
 * Back to the move that decided the learner's run, changed alone, with the run as it was and as it
 * is now side by side. Leaving keeps the new one ("Keep this one").
 */
export function SimulationWayBackView({
  answer,
  isLocked,
  onAnswer,
  step,
}: LessonStepViewProps<SimulationStep>) {
  const { state } = useLessonPlayer();
  const host = useSituationHost();
  const { situation } = step.content;
  const words = useSituationWords(situation);
  const starts = startsFor(situation, useWorldValues(situation.world?.id));

  const before = learnerRun({
    answers: state.answers,
    revealed: state.revealed,
    saved: host.saved,
    situation,
    steps: Object.values(state.steps),
  });

  const edited = answerChoices(answer);
  const kept = edited.length > 0 ? edited : (host.saved[step.id] ?? []);
  const first = getWayBack({ before, changed: null, situation, starts });
  const changed = kept.find((choice) => choice.beat === first?.beat.id) ?? null;
  const back = getWayBack({ before, changed, situation, starts });

  if (!back) {
    return null;
  }

  function change(choice: SituationChoice | null) {
    if (!choice || !back) {
      return;
    }

    const next = getWayBack({ before, changed: choice, situation, starts });
    onAnswer(next ? { choices: next.nowChoices, kind: "simulation" } : null);
  }

  const rows = situation.wayBack.readings.flatMap((id) => {
    const was = words.reading(id, back.before.state);
    const now = back.now ? words.reading(id, back.now.state) : null;
    return was && now ? [{ after: now.text, before: was.text, label: was.label }] : [];
  });

  const move = back.beat.moves.find((item) => item.id === back.selected.move);

  const prompt =
    back.claim === "protected" ? situation.wayBack.afterSound : situation.wayBack.afterBite;

  return (
    <PlayerChoiceScene>
      <PlayerChoiceScenePrompt>
        <LessonQuestion>{prompt}</LessonQuestion>
      </PlayerChoiceScenePrompt>

      {back.fixedMove ? (
        move?.inputs.map((input) => {
          const value = back.selected.inputs[input.id] ?? input.start;

          return (
            <div className="flex flex-wrap items-center justify-between gap-3" key={input.id}>
              <span className="text-lg">{input.label}</span>
              <SituationStepper
                disabled={isLocked}
                input={input}
                onChange={(next) =>
                  change({
                    ...back.selected,
                    inputs: { ...back.selected.inputs, [input.id]: next },
                  })
                }
                text={words.value(input.unit, value)}
                value={value}
              />
            </div>
          );
        })
      ) : (
        <SituationMoves
          beat={back.beat}
          choice={back.selected}
          format={(input, value) => words.value(input.unit, value)}
          inRunOnly={false}
          isLocked={isLocked}
          onChange={change}
        />
      )}

      <SituationCompare rows={rows} />
    </PlayerChoiceScene>
  );
}
