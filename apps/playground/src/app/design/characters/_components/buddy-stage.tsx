"use client";

import { BUDDY_KINDS } from "@/design-system/characters";
import { type BuddyExpression } from "@zoonk/ui/components/buddy";
import { type ActorHandle, type BuddyActName, BuddyActor } from "@zoonk/ui/components/buddy-actor";
import { type BeltColor } from "@zoonk/utils/belt-level";
import { type BuddyGlasses, type BuddyKind } from "@zoonk/utils/buddy";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Stage, StageChoice, stageRate, useStageSwitches } from "./stage";

const ACTS: readonly { label: string; name: BuddyActName; start: BuddyExpression }[] = [
  { label: "Blink", name: "blink", start: "happy" },
  { label: "Glance", name: "glance", start: "happy" },
  { label: "Smile", name: "smile", start: "neutral" },
  { label: "Cheer", name: "cheer", start: "happy" },
  { label: "Surprise", name: "surprise", start: "neutral" },
  { label: "Proud", name: "proud", start: "happy" },
];

const KINDS = BUDDY_KINDS.map(({ kind, name }) => ({ label: name, value: kind }));

const STAGES: readonly { label: string; value: BeltColor }[] = [
  { label: "Baby", value: "white" },
  { label: "Young", value: "orange" },
  { label: "Adult", value: "blue" },
];

export const GLASSES: readonly { label: string; value: BuddyGlasses }[] = [
  { label: "Round", value: "round" },
  { label: "Star", value: "star" },
  { label: "Aviator", value: "aviator" },
  { label: "Cat-eye", value: "catEye" },
  { label: "Retro", value: "retro" },
  { label: "Monocle", value: "monocle" },
  { label: "Diamond", value: "diamond" },
  { label: "Heart", value: "heart" },
  { label: "Shutter", value: "shutter" },
  { label: "Half-moon", value: "halfMoon" },
  { label: "Goggles", value: "goggles" },
  { label: "Hexagon", value: "hexagon" },
  { label: "Flip-up", value: "flipUp" },
];

export function BuddyStage({ energy }: { energy: number }) {
  const actor = useRef<ActorHandle<BuddyActName>>(null);
  const switches = useStageSwitches();
  const [kind, setKind] = useState<BuddyKind>("zu");
  const [beltColor, setBeltColor] = useState<BeltColor>("orange");
  const [glasses, setGlasses] = useState<BuddyGlasses>("round");
  const [take, setTake] = useState<{ act: BuddyActName; id: number } | null>(null);
  const start = ACTS.find((act) => act.name === take?.act)?.start ?? "happy";
  const rate = stageRate(switches.slow);

  const playTake = useEffectEvent((act: BuddyActName) => {
    void actor.current?.play(act, { playbackRate: rate });
  });

  useEffect(() => {
    if (take) {
      playTake(take.act);
    }
  }, [take]);

  return (
    <Stage
      acts={ACTS}
      controls={
        <div className="flex flex-col gap-1.5">
          <StageChoice choices={KINDS} label="Buddy" onChange={setKind} value={kind} />
          <StageChoice choices={STAGES} label="Stage" onChange={setBeltColor} value={beltColor} />
          <StageChoice choices={GLASSES} label="Glasses" onChange={setGlasses} value={glasses} />
        </div>
      }
      current={take?.act ?? null}
      name="The buddy"
      onPlay={(act) => setTake((previous) => ({ act, id: (previous?.id ?? 0) + 1 }))}
      switches={switches}
    >
      <BuddyActor
        beltColor={beltColor}
        className="h-56"
        energy={energy}
        expression={start}
        glasses={glasses}
        key={take?.id ?? 0}
        kind={kind}
        ref={actor}
        studiedToday
      />
    </Stage>
  );
}
