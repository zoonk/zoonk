"use client";

import { Burst, type Spark } from "@zoonk/ui/components/burst";
import { BEAT_MS } from "@zoonk/ui/lib/motion";

/** In px from the object's middle. */
const STAGE_SPARKS: readonly Spark[] = [
  { size: 13, x: -128, y: -50 },
  { size: 10, x: -68, y: -118 },
  { size: 14, x: 18, y: -136 },
  { size: 10, x: 98, y: -96 },
  { size: 13, x: 136, y: -8 },
  { size: 10, x: 104, y: 82 },
  { size: 12, x: -12, y: 132 },
  { size: 10, x: -108, y: 84 },
];

/** A peak's one burst, around its stage's object. It plays only on the press that opened the screen. */
export function StageBurst() {
  return <Burst className="text-brain top-1/2 left-1/2" delayMs={BEAT_MS} sparks={STAGE_SPARKS} />;
}
