"use client";

import { Road, type RoadPlace } from "@zoonk/learn/_components/road";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { cn } from "@zoonk/ui/lib/utils";
import { type BuddyKind } from "@zoonk/utils/buddy";
import { useState } from "react";
import { ADAPTERS, BUDDY } from "../../design/moments/celebration-specimens";
import { getStages } from "./learn-fixtures";
import { SectionLabel } from "./specimen-page";

const TOTAL = 28;

type Shot = Pick<
  React.ComponentProps<typeof Road>,
  "daysLeft" | "progress" | "seen" | "stages" | "total"
>;

function getProgress({ level = null, value }: { level?: "A1" | null; value: number }) {
  return { done: Math.round(value * 1000), level, total: 1000, value };
}

const MIDWAY = 11;

const SHOTS: Readonly<Record<string, Shot>> = {
  buddies: {
    progress: getProgress({ value: 0.39 }),
    stages: getStages({ at: MIDWAY, total: TOTAL }),
    total: TOTAL,
  },
  "buddies-finished": {
    progress: getProgress({ value: 1 }),
    stages: getStages({ at: 12, total: 11 }),
    total: 11,
  },
  call: {
    progress: getProgress({ level: "A1", value: 0.091 }),
    stages: getStages({ at: 9.5, closer: "call", total: TOTAL }),
    total: TOTAL,
  },
  days: {
    daysLeft: 12,
    progress: getProgress({ value: 0.036 }),
    stages: getStages({ at: 17, total: TOTAL }),
    total: TOTAL,
  },
  end: {
    progress: getProgress({ value: 0.82 }),
    stages: getStages({ at: 10, total: 11 }),
    total: 11,
  },
  finished: {
    progress: getProgress({ value: 1 }),
    stages: getStages({ at: 12, total: 11 }),
    total: 11,
  },
  "finished-seen": {
    progress: getProgress({ value: 1 }),
    seen: 24,
    stages: getStages({ at: 29, total: TOTAL }),
    total: TOTAL,
  },
  first: {
    progress: getProgress({ value: 0.004 }),
    stages: getStages({ at: 1, total: TOTAL }),
    total: TOTAL,
  },
  high: {
    progress: getProgress({ value: 0.45 }),
    stages: getStages({ at: 117, total: 260 }),
    total: 260,
  },
  last: {
    progress: getProgress({ value: 0.96 }),
    stages: getStages({ at: 11.5, total: 11 }),
    total: 11,
  },
  midway: {
    progress: getProgress({ value: 0.39 }),
    stages: getStages({ at: MIDWAY, total: TOTAL }),
    total: TOTAL,
  },
  past: {
    progress: getProgress({ value: 0.39 }),
    seen: 5,
    stages: getStages({ at: MIDWAY, total: TOTAL }),
    total: TOTAL,
  },
  seen: {
    progress: getProgress({ value: 0.39 }),
    seen: 12,
    stages: getStages({ at: MIDWAY, total: TOTAL }),
    total: TOTAL,
  },
  trickster: {
    progress: getProgress({ value: 0.43 }),
    stages: getStages({ at: 12.5, total: TOTAL }),
    total: TOTAL,
  },
};

const KINDS: readonly BuddyKind[] = ["zu", "beep", "noodle", "otto"];
const WIDTHS = ["320px", "390px", "640px", "1000px", "1900px"] as const;

function hrefFor({ stage }: RoadPlace) {
  return `#stage-${stage.id}`;
}

/** Press a stage to look at it, or the learner's to come back. */
function Live() {
  const [seen, setSeen] = useState<number | undefined>();
  const stages = getStages({ at: MIDWAY, total: TOTAL });

  return (
    <div
      onClickCapture={(event) => {
        const link = event.target instanceof Element ? event.target.closest("a") : null;
        const id = Number(link?.getAttribute("href")?.replace("#stage-", ""));

        if (link) {
          event.preventDefault();
          setSeen(id === MIDWAY ? undefined : id);
        }
      }}
    >
      <Road
        buddy={BUDDY}
        hrefFor={hrefFor}
        progress={getProgress({ level: "A1", value: 0.391 })}
        seen={seen}
        stages={stages}
        total={TOTAL}
      />
    </div>
  );
}

function Roads({ state }: { state: string }) {
  const shot = SHOTS[state] ?? SHOTS.midway;

  if (state === "live" || !shot) {
    return <Live />;
  }

  if (state.startsWith("buddies")) {
    return KINDS.map((kind) => (
      <Road buddy={{ ...BUDDY, kind }} hrefFor={hrefFor} key={kind} {...shot} />
    ));
  }

  if (state === "widths") {
    return WIDTHS.map((width) => (
      <section key={width}>
        <SectionLabel>{width}</SectionLabel>
        <div style={{ width }}>
          <Road buddy={BUDDY} hrefFor={hrefFor} {...shot} />
        </div>
      </section>
    ));
  }

  return <Road buddy={BUDDY} hrefFor={hrefFor} {...shot} />;
}

export function RoadSpecimen({ state }: { state: string }) {
  return (
    <LearnProvider adapters={ADAPTERS}>
      <div className={cn("flex flex-col gap-8 py-6", FRAME_GUTTER_CLASS)}>
        <Roads state={state} />
      </div>
    </LearnProvider>
  );
}
