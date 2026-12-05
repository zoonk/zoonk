"use client";

import { useState } from "react";
import { StageScreen } from "./stage-screen";
import { getStageShots } from "./stage-shots";

const STORY = ["three", "level", "energy", "week", "goal"] as const;

/** A story to step through, so each screen's one beat plays as it arrives. */
function Story() {
  const [current, setCurrent] = useState(0);
  const shot = getStageShots(true)[STORY[current] ?? "three"];

  if (!shot) {
    return null;
  }

  return (
    <StageScreen
      current={current}
      key={current}
      onBack={() => setCurrent(Math.max(0, current - 1))}
      onContinue={() => setCurrent((current + 1) % STORY.length)}
      shot={shot}
      total={STORY.length}
    />
  );
}

const PLACE: Readonly<Record<string, { current: number; total: number }>> = {
  goal: { current: 1, total: 3 },
  level: { current: 1, total: 3 },
  week: { current: 0, total: 3 },
};

export function StageSpecimen({ state }: { state: string }) {
  if (state === "story") {
    return <Story />;
  }

  const shots = getStageShots(false);
  const shot = shots[state] ?? shots["done-lesson"];
  const place = PLACE[state] ?? { current: 0, total: 2 };

  return shot ? <StageScreen current={place.current} shot={shot} total={place.total} /> : null;
}
