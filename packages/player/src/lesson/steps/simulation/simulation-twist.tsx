"use client";

import { shownBeforeEnd } from "@zoonk/core/library/simulations/situation-drawing";
import { gradeSituationTwist } from "@zoonk/core/library/simulations/situation-replay";
import { runSituation } from "@zoonk/core/library/simulations/situation-run";
import {
  type Situation,
  type SituationBeat,
  type SituationChoice,
  type SituationTwist,
} from "@zoonk/core/library/steps/contract/simulation-content";
import { useState } from "react";
import {
  PlayerChoiceScene,
  PlayerChoiceScenePrompt,
} from "../../../components/player-choice-scene";
import { LessonChoiceOptions } from "../../_components/lesson-choice-options";
import { LessonQuestion } from "../../_components/lesson-step-text";
import { type LessonStepViewProps } from "../lesson-step-view-props";
import { type SimulationStep, answerChoices } from "./simulation-progress";
import { SituationDrawing } from "./situation-drawing";
import { SituationLedger } from "./situation-ledger";
import { SituationMoves } from "./situation-moves";
import { useSituationWords } from "./use-situation-words";

type PlanTwist = Extract<SituationTwist, { kind: "plan" }>;

function reachedBeats(situation: Situation, twist: PlanTwist, picks: readonly SituationChoice[]) {
  const played: SituationChoice[] = [];
  const beats: SituationBeat[] = [];

  for (const _ of situation.beats) {
    const result = runSituation(situation, played, { facts: twist.facts });

    if (result.status !== "awaiting") {
      return { beats, complete: result.status === "ended", played };
    }

    beats.push(result.beat);
    const pick = picks.find((choice) => choice.beat === result.beat.id);

    if (!pick) {
      return { beats, complete: false, played };
    }

    played.push(pick);
  }

  return {
    beats,
    complete: runSituation(situation, played, { facts: twist.facts }).status === "ended",
    played,
  };
}

/**
 * A twist's own figures, drawn as the decision draws its case, so nothing is remembered from
 * earlier. A drawing shows the moves picked so far, never the end a check grades.
 */
function TwistFigure({
  played,
  situation,
  twist,
}: {
  played: readonly SituationChoice[];
  situation: Situation;
  twist: SituationTwist;
}) {
  const words = useSituationWords(situation);
  const { view } = situation;

  if (view.kind === "ledger") {
    return (
      <SituationLedger bars={words.factBars(view.fact, twist.facts)} caption={view.factLabel} />
    );
  }

  return view.kind === "drawing" ? (
    <SituationDrawing
      facts={twist.facts}
      shown={shownBeforeEnd(situation, played, { facts: twist.facts })}
      situation={situation}
    />
  ) : null;
}

function PlanTwistView({
  answer,
  isLocked,
  onAnswer,
  step,
  twist,
}: LessonStepViewProps<SimulationStep> & { twist: PlanTwist }) {
  const { situation } = step.content;
  const words = useSituationWords(situation);
  const [picks, setPicks] = useState<SituationChoice[]>(() => answerChoices(answer));
  const { beats, played } = reachedBeats(situation, twist, picks);

  function pick(beat: SituationBeat, choice: SituationChoice | null) {
    const next = [...picks.filter((item) => item.beat !== beat.id), ...(choice ? [choice] : [])];
    const reached = reachedBeats(situation, twist, next);

    setPicks(next);
    onAnswer(reached.complete ? { choices: reached.played, kind: "simulation" } : null);
  }

  return (
    <PlayerChoiceScene>
      <PlayerChoiceScenePrompt>
        <LessonQuestion>{twist.prompt}</LessonQuestion>
        <TwistFigure played={played} situation={situation} twist={twist} />
      </PlayerChoiceScenePrompt>

      {beats.map((beat, index) => (
        <section className="flex w-full flex-col gap-3" key={beat.id}>
          {index > 0 && <h3 className="text-muted-foreground text-base">{beat.prompt}</h3>}
          <SituationMoves
            beat={beat}
            choice={picks.find((item) => item.beat === beat.id) ?? null}
            format={(input, value) => words.value(input.unit, value)}
            inRunOnly={false}
            isLocked={isLocked}
            onChange={(choice) => pick(beat, choice)}
          />
        </section>
      ))}
    </PlayerChoiceScene>
  );
}

/** The check decides afresh on the situation's seeded state, never the learner's carried one. */
export function SimulationTwistView(props: LessonStepViewProps<SimulationStep>) {
  const { answer, isLocked, onAnswer, result, step } = props;
  const { screen, situation } = step.content;

  const twist = situation.twists.find(
    (item) => screen.kind === "twist" && item.id === screen.twist,
  );

  if (!twist) {
    return null;
  }

  if (twist.kind === "plan") {
    return <PlanTwistView {...props} twist={twist} />;
  }

  const correct = twist.options[0]
    ? gradeSituationTwist(situation, twist.id, { optionId: twist.options[0].id })
    : null;

  const selectedId = answer?.kind === "simulation" ? (answer.optionId ?? null) : null;

  return (
    <PlayerChoiceScene>
      <PlayerChoiceScenePrompt>
        <LessonQuestion>{twist.prompt}</LessonQuestion>
        <TwistFigure played={twist.choices} situation={situation} twist={twist} />
      </PlayerChoiceScenePrompt>

      <LessonChoiceOptions
        isLocked={isLocked}
        onSelect={(optionId) => onAnswer(optionId ? { kind: "simulation", optionId } : null)}
        options={twist.options.map((option) => ({
          id: option.id,
          isCorrect: option.id === correct?.correctOptionId,
          text: option.text,
        }))}
        result={result}
        selectedId={selectedId}
      />
    </PlayerChoiceScene>
  );
}
