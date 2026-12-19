"use client";

import { shownAt, shownBeforeEnd } from "@zoonk/core/library/simulations/situation-drawing";
import { type SituationChoice } from "@zoonk/core/library/steps/contract/simulation-content";
import { useEffect, useRef } from "react";
import {
  PlayerChoiceScene,
  PlayerChoiceScenePrompt,
} from "../../../components/player-choice-scene";
import { PlayerReadScene, PlayerReadSceneBody } from "../../../components/player-read-scene";
import { LessonQuestion, LessonStepHeading } from "../../_components/lesson-step-text";
import { useLessonPlayer } from "../../lesson-player-context";
import { type LessonStepViewProps } from "../lesson-step-view-props";
import {
  type SimulationStep,
  carriedIn,
  getRunProgress,
  pickRunChoice,
} from "./simulation-progress";
import { SituationDrawing } from "./situation-drawing";
import { useSituationHost } from "./situation-host";
import { SituationLedger } from "./situation-ledger";
import { SituationMoves } from "./situation-moves";
import { SituationLines, SituationReadings } from "./situation-readings";
import { useSituationWords } from "./use-situation-words";

export function SimulationRunView({
  answer,
  isLocked,
  onAnswer,
  step,
}: LessonStepViewProps<SimulationStep>) {
  const { state } = useLessonPlayer();
  const last = useSituationHost().saved[step.id];

  const reopened = useRef(false);

  // Reopened, the run starts on the learner's last moves, picked but not yet confirmed.
  useEffect(() => {
    if (!reopened.current && !answer && last && last.length > 0) {
      onAnswer({ choices: last, kind: "simulation" });
    }

    reopened.current = true;
  }, [answer, last, onAnswer]);

  const { situation } = step.content;
  const words = useSituationWords(situation);
  const carried = carriedIn(state.situationContexts, situation);

  const progress = getRunProgress({
    answer,
    carried,
    confirmed: state.revealed[step.id] ?? 0,
    step,
  });

  const { view } = situation;

  if (progress.stage === "consequence") {
    const { outcome, outcomeTurn, state: run } = progress.run;

    return (
      <PlayerReadScene>
        <LessonStepHeading>{words.fill(outcome.title, run, outcomeTurn)}</LessonStepHeading>

        {view.kind === "ledger" && (
          <SituationLedger
            bars={words.quantityBars(view.quantity, run)}
            caption={view.quantityLabel}
            marked={outcomeTurn}
          />
        )}

        {view.kind === "drawing" && (
          <SituationDrawing shown={shownAt(progress.run)} situation={situation} />
        )}

        {view.kind === "conversation" && (
          <SituationReadings readings={view.readings} run={run} words={words} />
        )}

        <PlayerReadSceneBody>{words.fill(outcome.text, run, outcomeTurn)}</PlayerReadSceneBody>
      </PlayerReadScene>
    );
  }

  const { beat, pending, played } = progress;

  function pick(choice: SituationChoice | null) {
    if (choice) {
      onAnswer(pickRunChoice(played, choice));
    } else {
      onAnswer(played.length > 0 ? { choices: played, kind: "simulation" } : null);
    }
  }

  return (
    <PlayerChoiceScene>
      <PlayerChoiceScenePrompt>
        <LessonQuestion>{beat.prompt}</LessonQuestion>

        {view.kind === "ledger" && (
          <SituationLedger
            bars={words.factBars(view.fact)}
            caption={view.factLabel}
            current={beat.turn}
          />
        )}

        {view.kind === "drawing" && (
          <SituationDrawing
            shown={shownBeforeEnd(situation, pending ? [...played, pending] : played, carried)}
            situation={situation}
          />
        )}

        {beat.lines && <SituationLines lines={beat.lines} />}
      </PlayerChoiceScenePrompt>

      <SituationMoves
        beat={beat}
        choice={pending}
        format={(input, value) => words.value(input.unit, value)}
        inRunOnly
        isLocked={isLocked}
        onChange={pick}
      />
    </PlayerChoiceScene>
  );
}
