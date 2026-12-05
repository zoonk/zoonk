"use client";

import { getStageShots } from "@/app/kit/_specimens/stage-shots";
import { Stage } from "@zoonk/learn/_components/stage";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { ADAPTERS } from "../../moments/celebration-specimens";

export function StoryBeatDemo() {
  const done = getStageShots(true).three;

  return (
    <LearnProvider adapters={ADAPTERS}>
      <div className="flex h-136 flex-col">
        <Stage>{done?.body}</Stage>
      </div>
    </LearnProvider>
  );
}
