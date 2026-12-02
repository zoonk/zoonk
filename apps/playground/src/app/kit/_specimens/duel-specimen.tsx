"use client";

import { CheckpointProvider } from "@zoonk/learn/checkpoints/checkpoint-context";
import { CheckpointDuelView } from "@zoonk/learn/checkpoints/checkpoint-duel-view";
import { CheckpointScreen } from "@zoonk/learn/checkpoints/checkpoint-screen";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { useMemo, useRef } from "react";
import { ADAPTERS, BUDDY } from "../../design/moments/celebration-specimens";
import {
  type DuelActions,
  type DuelCheckpoint,
  type FightSize,
  RIGHT_OPTION,
  duelCheckpoint,
  duelCompletion,
  duelState,
} from "./duel-fixtures";

const GRADING_MS = 200;
const HREFS = { continue: "", exit: "/kit" };

const HIT = true;
const MISS = false;

type LiveDuel = { answered: readonly boolean[]; quiet?: boolean; size: FightSize };

/** Verdicts so far; a playable duel starts after them. `quiet` is the Sounds setting turned off. */
const LIVE: Readonly<Record<string, LiveDuel>> = {
  live: { answered: [], size: "phase" },
  "near-loss": { answered: [HIT, MISS, HIT, MISS, HIT, HIT, MISS], size: "phase" },
  "near-win": { answered: [HIT, HIT, MISS, HIT, HIT, HIT, HIT], size: "phase" },
  quiet: { answered: [HIT, HIT, MISS, HIT, HIT, HIT, HIT], quiet: true, size: "phase" },
  weekly: { answered: [], size: "weekly" },
};

/** Verdicts with the last one on screen, as the bar shows it. */
const BEATS: Readonly<Record<string, { size: FightSize; verdicts: readonly boolean[] }>> = {
  deciding: { size: "phase", verdicts: [HIT, HIT, MISS, HIT, HIT, MISS, HIT, HIT, HIT] },
  hit: { size: "phase", verdicts: [HIT, HIT, HIT] },
  "last-chance": { size: "phase", verdicts: [HIT, MISS, HIT, MISS, HIT, HIT, MISS] },
  miss: { size: "phase", verdicts: [HIT, HIT, HIT, MISS, HIT, MISS] },
  tenth: { size: "phase", verdicts: [HIT, MISS, HIT, HIT, MISS, HIT, HIT, MISS, HIT, MISS] },
  "weekly-hit": { size: "weekly", verdicts: [HIT, HIT] },
  "weekly-miss": { size: "weekly", verdicts: [HIT, MISS] },
};

const ENDED: Readonly<Record<string, DuelCheckpoint>> = {
  lost: duelCheckpoint({
    result: { correct: 5, passed: false, total: 9 },
    retry: "tomorrow",
    size: "phase",
  }),
  "weekly-lost": duelCheckpoint({
    result: { correct: 2, passed: false, total: 4 },
    retry: "open",
    size: "weekly",
  }),
  "weekly-won": duelCheckpoint({ result: { correct: 4, passed: true, total: 5 }, size: "weekly" }),
  won: duelCheckpoint({ result: { correct: 7, passed: true, total: 8 }, size: "phase" }),
};

function wait(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

function Screen({
  actions,
  checkpoint,
  quiet = false,
}: {
  actions: DuelActions;
  checkpoint: DuelCheckpoint;
  quiet?: boolean;
}) {
  return (
    <LearnProvider adapters={ADAPTERS}>
      <CheckpointScreen
        actions={actions}
        buddy={BUDDY}
        checkpoint={checkpoint}
        hrefs={HREFS}
        soundsEnabled={!quiet}
      />
    </LearnProvider>
  );
}

/** The real duel with a grader in the page: it plays to either end, sounds and showdown included. */
function Live({ answered, quiet, size }: LiveDuel) {
  const checkpoint = useMemo(() => duelCheckpoint({ answered, size }), [answered, size]);
  const verdicts = useRef([...answered]);

  const actions = useMemo<DuelActions>(
    () => ({
      answer: async ({ answer }) => {
        const isCorrect = "selectedIndex" in answer && answer.selectedIndex === RIGHT_OPTION;
        await wait(GRADING_MS);
        verdicts.current = [...verdicts.current, isCorrect];
        return { isCorrect, reinforcementLessons: null, transcript: null };
      },
      finish: async () => {
        await wait(GRADING_MS);
        return duelCompletion({ checkpoint, verdicts: verdicts.current });
      },
    }),
    [checkpoint],
  );

  return <Screen actions={actions} checkpoint={checkpoint} quiet={quiet} />;
}

const STILL: DuelActions = { answer: async () => null, finish: async () => null };

async function ignore() {
  // A still picture: nothing to send.
}

/** One answer's beat held on screen, to look at. */
function Beat({ size, verdicts }: { size: FightSize; verdicts: readonly boolean[] }) {
  const checkpoint = duelCheckpoint({ size });

  return (
    <LearnProvider adapters={ADAPTERS}>
      <CheckpointProvider
        value={{
          answersGiven: {},
          buddy: BUDDY,
          checkpoint,
          duel: {
            confirm: ignore,
            next: ignore,
            retry: ignore,
            select: ignore,
            state: duelState(verdicts),
          },
          hrefs: HREFS,
          soundsEnabled: false,
        }}
      >
        <CheckpointDuelView />
      </CheckpointProvider>
    </LearnProvider>
  );
}

export function DuelSpecimen({ state }: { state: string }) {
  const beat = BEATS[state];
  const ended = ENDED[state];

  if (beat) {
    return <Beat size={beat.size} verdicts={beat.verdicts} />;
  }

  if (ended) {
    return <Screen actions={STILL} checkpoint={ended} />;
  }

  const live = LIVE[state] ?? LIVE.live;
  return live ? <Live {...live} /> : null;
}
