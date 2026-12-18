"use client";

import { type SituationChoice } from "@zoonk/core/library/steps/contract/simulation-content";
import {
  PlayerChoiceScene,
  PlayerChoiceScenePrompt,
} from "../../../components/player-choice-scene";
import { LessonQuestion } from "../../_components/lesson-step-text";
import { useLessonPlayer } from "../../lesson-player-context";
import { type LessonStepViewProps } from "../lesson-step-view-props";
import { type SimulationStep, answerChoices, getWayBack, learnerRun } from "./simulation-progress";
import { SituationCompare } from "./situation-compare";
import { useCarried, useSituationHost } from "./situation-host";
import { SituationMoves } from "./situation-moves";
import { SituationInputRow } from "./situation-stepper";
import { useSituationWords } from "./use-situation-words";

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
  const carried = useCarried(situation);

  const before = learnerRun({
    answers: state.answers,
    revealed: state.revealed,
    saved: host.saved,
    situation,
    steps: Object.values(state.steps),
  });

  const edited = answerChoices(answer);
  const kept = edited.length > 0 ? edited : (host.saved[step.id] ?? []);
  const first = getWayBack({ before, carried, changed: null, situation });
  const changed = kept.find((choice) => choice.beat === first?.beat.id) ?? null;
  const back = getWayBack({ before, carried, changed, situation });

  if (!back) {
    return null;
  }

  function change(choice: SituationChoice | null) {
    if (!choice || !back) {
      return;
    }

    const next = getWayBack({ before, carried, changed: choice, situation });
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
            <SituationInputRow
              disabled={isLocked}
              input={input}
              key={input.id}
              onChange={(next) =>
                change({ ...back.selected, inputs: { ...back.selected.inputs, [input.id]: next } })
              }
              text={words.value(input.unit, value)}
              value={value}
            />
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
