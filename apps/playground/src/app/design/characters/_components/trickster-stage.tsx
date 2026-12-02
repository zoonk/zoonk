"use client";

import { type TricksterExpression } from "@zoonk/ui/components/trickster";
import {
  type ActorHandle,
  type TricksterActName,
  TricksterActor,
} from "@zoonk/ui/components/trickster-actor";
import { type SoundName, playSound, preloadSounds } from "@zoonk/ui/lib/sounds";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Stage, stageRate, useStageSwitches } from "./stage";

type Take = "blink" | "defeat" | "flinch" | "sly" | "smug" | "smugThenDefeat" | "triumph";

/** Each take plays with the sound the duel gives its moment, and the cracks his shield has by then. */
const ACTS: readonly {
  cracks: 0 | 1 | 2;
  label: string;
  name: Take;
  sound?: SoundName;
  start: TricksterExpression;
}[] = [
  { cracks: 0, label: "Blink", name: "blink", start: "sly" },
  {
    cracks: 1,
    label: "Flinch: a hit cracks the shield",
    name: "flinch",
    sound: "crack",
    start: "smug",
  },
  { cracks: 0, label: "Smug: a miss bounces off", name: "smug", sound: "knock", start: "sly" },
  { cracks: 0, label: "Back to sly", name: "sly", start: "smug" },
  {
    cracks: 2,
    label: "Defeated: the shield breaks",
    name: "defeat",
    sound: "shatter",
    start: "sly",
  },
  { cracks: 2, label: "Triumph: the shield holds", name: "triumph", sound: "encore", start: "sly" },
  { cracks: 2, label: "Smug, then defeated", name: "smugThenDefeat", start: "sly" },
];

const SOUNDS = ACTS.flatMap((act) => (act.sound ? [act.sound] : []));

const BEAT_BETWEEN_MS = 700;

function wait(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function perform(actor: ActorHandle<TricksterActName>, take: Take, rate: number) {
  if (take === "smugThenDefeat") {
    playSound("knock");
    await actor.play("smug", { playbackRate: rate });
    await wait(BEAT_BETWEEN_MS / rate);
    playSound("shatter");
    await actor.play("defeat", { playbackRate: rate });
    return;
  }

  const sound = ACTS.find((act) => act.name === take)?.sound;

  if (sound) {
    playSound(sound);
  }

  await actor.play(take, { playbackRate: rate });
}

export function TricksterStage() {
  const actor = useRef<ActorHandle<TricksterActName>>(null);
  const switches = useStageSwitches();
  const [take, setTake] = useState<{ act: Take; id: number } | null>(null);
  const shown = ACTS.find((act) => act.name === take?.act);
  const rate = stageRate(switches.slow);

  const playTake = useEffectEvent((act: Take) => {
    if (actor.current) {
      void perform(actor.current, act, rate);
    }
  });

  useEffect(() => {
    preloadSounds(SOUNDS);
  }, []);

  useEffect(() => {
    if (take) {
      playTake(take.act);
    }
  }, [take]);

  return (
    <Stage
      acts={ACTS}
      current={take?.act ?? null}
      name="The Trickster"
      onPlay={(act) => setTake((previous) => ({ act, id: (previous?.id ?? 0) + 1 }))}
      switches={switches}
    >
      <TricksterActor
        className="size-52"
        cracks={shown?.cracks ?? 0}
        expression={shown?.start ?? "sly"}
        key={take?.id ?? 0}
        ref={actor}
      />
    </Stage>
  );
}
