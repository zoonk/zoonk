"use client";

import { type StoryBeat } from "@zoonk/core/sessions/completion-story-contract";
import { CountUp } from "@zoonk/ui/components/count-up";
import { useExtracted, useFormatter } from "next-intl";
import { Road } from "../../_components/road";
import { HOP_LANDS_MS } from "../../_components/road-marks";
import { toRoadStages } from "../../_components/road-view";
import { StageLabel, StageObject, StageTitle } from "../../_components/stage";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { type GainedPercent, getGainedPercent, toShare } from "./gained-percent";

function useFormatSteps(digits: GainedPercent["digits"]) {
  const format = useFormatter();

  return (steps: number) =>
    format.number(toShare({ digits, steps }), {
      maximumFractionDigits: digits,
      minimumFractionDigits: digits,
      style: "percent",
    });
}

function GoalPercent({
  arrives,
  delayMs,
  gained,
}: {
  arrives: boolean;
  delayMs: number;
  gained: GainedPercent;
}) {
  const { from, to } = gained;
  const formatSteps = useFormatSteps(gained.digits);

  return (
    <span className="text-success-text text-2xl leading-none font-semibold tabular-nums lg:text-3xl">
      {arrives ? (
        <CountUp delayMs={delayMs} format={formatSteps} from={from} value={to} />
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

type StageEnd = NonNullable<Extract<StoryBeat, { kind: "block" }>["stage"]>;

/**
 * An exam's percent says what it's a percent of, or it would read as a score, and a language's names
 * the level it counts. Any other goal can be named by an order ("Understand the stock market"), so
 * its name stays out of the sentence.
 */
function GainedShare({
  gained,
  goal,
  ...count
}: {
  arrives: boolean;
  delayMs: number;
  gained: GainedPercent;
  goal: StageEnd["goal"];
}) {
  const t = useExtracted();
  const formatSteps = useFormatSteps(gained.digits);

  const percent = drawPercent({ ...count, gained });
  const share = formatSteps(gained.to);

  if (goal.kind === "exam") {
    return t.rich({
      description:
        "Under a finished stage's title: how much of what the exam asks the learner has studied, such as “14.5% of ENEM 2027 studied”. It isn't a score. {share} is the number, drawn large.",
      message: "<percent>{share}</percent> of {goal} studied",
      values: { goal: goal.displayName, percent, share },
    });
  }

  return goal.level
    ? t.rich({
        description:
          "Under a finished stage's title: how much of a language level the learner has done, such as “26% of A1 done”. {share} is the number, drawn large: start with it where your language can, and attach no ending to it, since the number changes.",
        message: "<percent>{share}</percent> of {level} done",
        values: { level: goal.level, percent, share },
      })
    : t.rich({
        description:
          "Under a finished stage's title: how much of what they set out to learn the learner has done, such as “43% of your goal”. {share} is the number, drawn large: start with it where your language can, and attach no ending to it, since the number changes.",
        message: "<percent>{share}</percent> of your goal",
        values: { percent, share },
      });
}

/** How much of the goal is done, once that's something to show. */
function GoalShare({ goal, ...count }: Omit<React.ComponentProps<typeof GainedShare>, "gained">) {
  const gained = getGainedPercent({ from: goal.before, to: goal.after });

  return (
    gained && (
      <StageLabel className="flex-wrap items-baseline gap-x-2">
        <GainedShare gained={gained} goal={goal} {...count} />
      </StageLabel>
    )
  );
}

/** The stage's own id, when it was finished ahead of the one the learner is at. */
function findLanded({ number, road: { current, stages } }: StageEnd) {
  return current && current.number < number
    ? stages.find((stage) => stage.number === number)?.id
    : undefined;
}

/**
 * A finished stage: the road with the buddy hopping on to what comes next, then how much of the goal
 * that makes. One finished ahead of the learner's own lands its check, and the buddy stays put.
 */
export function StageEndScreen({
  arrives,
  buddy,
  end,
}: {
  arrives: boolean;
  buddy: LearnBuddy | null;
  end: StageEnd;
}) {
  const t = useExtracted();
  const { goal, number, road } = end;
  const landed = findLanded(end);

  return (
    <>
      <StageObject className="pb-0">
        <Road
          arrives={arrives}
          buddy={buddy}
          landed={landed}
          size="story"
          stages={toRoadStages(road)}
          total={road.total}
        />
      </StageObject>
      <StageTitle>
        {t({
          description: "The learner finished one of the numbered parts of their plan.",
          message: "Stage {number, number} complete",
          values: { number },
        })}
      </StageTitle>
      <GoalShare arrives={arrives} delayMs={landed === undefined ? HOP_LANDS_MS : 0} goal={goal} />
    </>
  );
}
