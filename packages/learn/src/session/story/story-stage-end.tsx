"use client";

import { CountUp } from "@zoonk/ui/components/count-up";
import { useExtracted, useFormatter } from "next-intl";
import { Road, type RoadStage } from "../../_components/road";
import { HOP_LANDS_MS } from "../../_components/road-marks";
import { StageLabel, StageObject, StageTitle } from "../../_components/stage";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { type GainedPercent, getGainedPercent, toShare } from "./gained-percent";

function GoalPercent({ arrives, gained }: { arrives: boolean; gained: GainedPercent }) {
  const format = useFormatter();
  const { digits, from, to } = gained;

  const formatSteps = (steps: number) =>
    format.number(toShare({ digits, steps }), {
      maximumFractionDigits: digits,
      minimumFractionDigits: digits,
      style: "percent",
    });

  return (
    <span className="text-success-text text-2xl leading-none font-semibold tabular-nums lg:text-3xl">
      {arrives ? (
        <CountUp delayMs={HOP_LANDS_MS} format={formatSteps} from={from} value={to} />
      ) : (
        formatSteps(to)
      )}
    </span>
  );
}

function drawPercent(props: React.ComponentProps<typeof GoalPercent>) {
  return function percent() {
    return <GoalPercent key="percent" {...props} />;
  };
}

/**
 * A finished stage: the road with the buddy hopping on to what comes next, then how much of the goal
 * that makes. `stages` is the road as it stands now, with the next place the learner's.
 */
export function StageEndScreen({
  arrives,
  buddy,
  goal,
  number,
  stages,
  total,
}: {
  arrives: boolean;
  buddy: LearnBuddy | null;
  /** `name` is what the percent is of: the course, the exam or the language's level. */
  goal: { from: number; name: string; to: number };
  number: number;
  stages: readonly RoadStage[];
  total: number;
}) {
  const t = useExtracted();
  const gained = getGainedPercent(goal);

  return (
    <>
      <StageObject className="pb-0">
        <Road
          arrives={arrives}
          buddy={buddy}
          className="w-[calc(100%+2*min(6vw,1.5rem))]"
          size="story"
          stages={stages}
          total={total}
        />
      </StageObject>
      <StageTitle>
        {t({
          description: "The learner finished one of the numbered parts of their plan.",
          message: "Stage {number, number} complete",
          values: { number },
        })}
      </StageTitle>
      <StageLabel className="flex-wrap items-baseline gap-x-2">
        {t.rich({
          description:
            "Under a finished stage's title: how much of the goal the learner has done, such as “43% of Photography” or “26% of A1”. <percent></percent> is the number, drawn large.",
          message: "<percent></percent> of {goal}",
          values: { goal: goal.name, percent: drawPercent({ arrives, gained }) },
        })}
      </StageLabel>
    </>
  );
}
