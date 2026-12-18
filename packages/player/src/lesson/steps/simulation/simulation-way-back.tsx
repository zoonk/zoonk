"use client";

import { shownAt } from "@zoonk/core/library/simulations/situation-drawing";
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
  carriedIn,
  getShownWayBack,
  getWayBack,
  learnerRun,
} from "./simulation-progress";
import { SituationCompare } from "./situation-compare";
import { SituationDrawing } from "./situation-drawing";
import { useSituationHost } from "./situation-host";
import { SituationLedger } from "./situation-ledger";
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
  const carried = carriedIn(state.situationContexts, situation);

  const before = learnerRun({
    answers: state.answers,
    carried,
    revealed: state.revealed,
    saved: host.saved,
    situation,
    steps: Object.values(state.steps),
  });

  const back = getShownWayBack({ answer, before, carried, saved: host.saved[step.id], situation });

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

  const { view } = situation;
  const shown = back.now ?? back.before;

  return (
    <PlayerChoiceScene>
      <PlayerChoiceScenePrompt>
        <LessonQuestion>{prompt}</LessonQuestion>

        {view.kind === "ledger" && (
          <SituationLedger
            bars={words.quantityBars(view.quantity, shown.state)}
            caption={view.quantityLabel}
            ghost={words.quantityBars(view.quantity, back.before.state)}
            marked={shown.outcomeTurn}
          />
        )}

        {view.kind === "drawing" && (
          <SituationDrawing
            ghost={shownAt(back.before)}
            shown={shownAt(shown)}
            situation={situation}
          />
        )}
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

      <SituationCompare hidden={view.kind !== "conversation"} rows={rows} />
    </PlayerChoiceScene>
  );
}
