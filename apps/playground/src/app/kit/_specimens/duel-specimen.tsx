"use client";

import { CheckpointProvider } from "@zoonk/learn/checkpoints/checkpoint-context";
import { CheckpointDuelView } from "@zoonk/learn/checkpoints/checkpoint-duel-view";
import { CheckpointScreen } from "@zoonk/learn/checkpoints/checkpoint-screen";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { type StoryHost, StoryHostProvider } from "@zoonk/learn/session/story/story-host";
import { useRef } from "react";
import { ADAPTERS, BUDDY } from "../../design/moments/celebration-specimens";
import {
  type DuelActions,
  type DuelCheckpoint,
  RIGHT_OPTION,
  duelCheckpoint,
  duelCompletion,
  duelState,
} from "./duel-fixtures";

const GRADING_MS = 200;
const HREFS = { challenge: () => "/kit", continue: "", exit: "/kit" };

const HIT = true;
const MISS = false;

type LiveDuel = { answered: readonly boolean[]; quiet?: boolean };

const LIVE: Readonly<Record<string, LiveDuel>> = {
  live: { answered: [] },
  "near-loss": { answered: [HIT, MISS, HIT, MISS, HIT] },
  "near-win": { answered: [HIT, HIT, MISS, HIT, HIT] },
  quiet: { answered: [HIT, HIT, MISS, HIT, HIT], quiet: true },
};

const BEATS: Readonly<Record<string, { verdicts: readonly boolean[] }>> = {
  deciding: { verdicts: [HIT, HIT, MISS, HIT, MISS, HIT] },
  hit: { verdicts: [HIT, HIT, HIT] },
  "last-chance": { verdicts: [HIT, MISS, HIT, MISS] },
  miss: { verdicts: [HIT, HIT, HIT, MISS] },
  tenth: { verdicts: [HIT, MISS, HIT, HIT, MISS, HIT, MISS] },
};

const ENDED: Readonly<Record<string, DuelCheckpoint>> = {
  lost: duelCheckpoint({ result: { correct: 3, passed: false, total: 6 }, retry: "open" }),
  won: duelCheckpoint({ result: { correct: 5, passed: true, total: 6 } }),
};

function ignoreMark() {
  // A picture marks nothing as shown.
}

/** The showdown is the first screen of the fight's story, which plays its sound through a host. */
const HOST: StoryHost = {
  certificatePath: () => "/kit",
  markCertificateShown: ignoreMark,
  markMilestoneShown: ignoreMark,
  soundsEnabled: true,
};

const QUIET_HOST: StoryHost = { ...HOST, soundsEnabled: false };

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
      <StoryHostProvider host={quiet ? QUIET_HOST : HOST}>
        <CheckpointScreen
          actions={actions}
          buddy={BUDDY}
          checkpoint={checkpoint}
          hrefs={HREFS}
          soundsEnabled={!quiet}
        />
      </StoryHostProvider>
    </LearnProvider>
  );
}

function Live({ answered, quiet }: LiveDuel) {
  const checkpoint = duelCheckpoint({ answered });
  const verdicts = useRef([...answered]);

  const actions: DuelActions = {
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
  };

  return <Screen actions={actions} checkpoint={checkpoint} quiet={quiet} />;
}

const STILL: DuelActions = { answer: async () => null, finish: async () => null };

async function ignore() {
  // A still picture: nothing to send.
}

function Beat({ verdicts }: { verdicts: readonly boolean[] }) {
  const checkpoint = duelCheckpoint({});

  return (
    <LearnProvider adapters={ADAPTERS}>
      <CheckpointProvider
        value={{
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
    return <Beat verdicts={beat.verdicts} />;
  }

  if (ended) {
    return <Screen actions={STILL} checkpoint={ended} />;
  }

  const live = LIVE[state] ?? LIVE.live;
  return live ? <Live {...live} /> : null;
}
