"use client";

import { DONE } from "@/app/kit/_specimens/story-beat-fixtures";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { Story } from "@zoonk/learn/session/story/story";
import { ADAPTERS, BUDDY, ignore } from "../../moments/celebration-specimens";

const BEATS = [DONE];

export function StoryBeatDemo() {
  return (
    <LearnProvider adapters={ADAPTERS}>
      <div className="flex h-136 flex-col">
        <Story
          beats={BEATS}
          exitHref="/kit"
          facts={{ buddy: BUDDY, testedOut: false }}
          headless
          live
          soundsEnabled={false}
          track={ignore}
        />
      </div>
    </LearnProvider>
  );
}
