"use client";

import { AnswerOption, AnswerOptionGroup } from "@zoonk/learn/_components/answer-option";
import { QuestionActions, QuestionMainAction } from "@zoonk/learn/_components/question-actions";
import { QuestionTitle } from "@zoonk/learn/_components/question-title";
import { TaskActionBar, TaskBody } from "@zoonk/learn/_components/task-layout";
import { type DuelBeat, TricksterShield } from "@zoonk/learn/checkpoints/trickster-shield";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { useState } from "react";
import { ADAPTERS } from "../../design/moments/celebration-specimens";

const PLATES = 7;
const CHANCES = 3;
const PERCENT = 100;
const LONG_PLATES = 16;
const LONG_CHANCES = 5;
const LONG_BROKEN = 9;

type Duel = { broken: number; chances: number; misses: number; plates: number };

const START: Duel = { broken: 0, chances: CHANCES, misses: 0, plates: PLATES };

const SHOTS: Record<string, Duel> = {
  last: { broken: 5, chances: CHANCES, misses: 2, plates: PLATES },
  long: { broken: LONG_BROKEN, chances: LONG_CHANCES, misses: 2, plates: LONG_PLATES },
  lost: { broken: 4, chances: CHANCES, misses: CHANCES, plates: PLATES },
  mid: { broken: 4, chances: CHANCES, misses: 1, plates: PLATES },
  start: START,
  won: { broken: PLATES, chances: CHANCES, misses: 1, plates: PLATES },
};

const OPTIONS = [
  "The state with the electron at rest",
  "The lowest energy the atom can have",
  "The state closest to the nucleus",
  "Any state that lasts a long time",
];

function Screen({
  beat = null,
  children,
  duel,
}: {
  beat?: DuelBeat | null;
  children?: React.ReactNode;
  duel: Duel;
}) {
  const answered = duel.broken + duel.misses;
  const questions = duel.plates + duel.chances - 1;

  return (
    <LearnProvider adapters={ADAPTERS}>
      <TaskFrame
        bar={
          <TaskActionBar>
            <QuestionActions>
              <QuestionMainAction action="check" />
            </QuestionActions>
          </TaskActionBar>
        }
        exitHref="/kit"
        fit="always"
        progress={{
          bar: (
            <TricksterShield
              beat={beat}
              broken={duel.broken}
              chances={duel.chances}
              held={duel.misses >= duel.chances}
              label={`Question ${answered + 1} of ${questions}`}
              misses={duel.misses}
              segments={duel.plates}
              value={(answered / questions) * PERCENT}
            />
          ),
        }}
      >
        <div className="min-h-0 flex-1 overflow-y-auto">
          <TaskBody>
            <QuestionTitle heading="h1">An atom&apos;s ground state is...</QuestionTitle>
            <AnswerOptionGroup>
              {OPTIONS.map((option, index) => (
                <AnswerOption key={option} marker={index + 1} picked={false}>
                  {option}
                </AnswerOption>
              ))}
            </AnswerOptionGroup>
            {children}
          </TaskBody>
        </div>
      </TaskFrame>
    </LearnProvider>
  );
}

/** A hit or a block on each press, so the plate's slam and the ring's landing play. */
function Live() {
  const [duel, setDuel] = useState(START);
  const [beat, setBeat] = useState<DuelBeat | null>(null);
  const over = duel.broken >= duel.plates || duel.misses >= duel.chances;

  const land = (next: DuelBeat) => {
    setBeat(next);

    setDuel({
      ...duel,
      broken: duel.broken + Number(next === "hit"),
      misses: duel.misses + Number(next === "block"),
    });
  };

  const restart = () => {
    setBeat(null);
    setDuel(START);
  };

  return (
    <Screen beat={beat} duel={duel}>
      <div className="flex gap-2">
        {over ? (
          <Button onClick={restart} variant="outline">
            Start over
          </Button>
        ) : (
          <>
            <Button onClick={() => land("hit")} variant="outline">
              Hit
            </Button>
            <Button onClick={() => land("block")} variant="outline">
              Block
            </Button>
          </>
        )}
      </div>
    </Screen>
  );
}

export function DuelHeaderSpecimen({ state }: { state: string }) {
  const duel = SHOTS[state];

  return duel ? <Screen duel={duel} /> : <Live />;
}
