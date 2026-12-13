"use client";

import { Readout } from "@zoonk/learn/_components/finish-readout";
import {
  type AnswerMark,
  AnswerMarks,
  BrainPowerCount,
} from "@zoonk/learn/_components/stage-readouts";
import { BuddyArt } from "@zoonk/learn/buddies/buddy-art";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { BUDDY } from "../../design/moments/celebration-specimens";

type Expression = React.ComponentProps<typeof BuddyArt>["expression"];

type BeltColor = NonNullable<typeof BUDDY>["beltColor"];

/** `beltColor` is the belt a screen is about, when it's newer than the one the buddy wore. */
export function Buddy({
  beltColor = BUDDY.beltColor,
  expression,
}: {
  beltColor?: BeltColor;
  expression: Expression;
}) {
  return (
    <BuddyArt
      buddy={{ ...BUDDY, beltColor }}
      className="[--buddy-height:--spacing(60)] lg:[--buddy-height:--spacing(72)] [@media(height<36em)]:[--buddy-height:--spacing(28)]"
      expression={expression}
      fit="ink"
    />
  );
}

export const LESSON: readonly AnswerMark[] = [
  "right",
  "right",
  "right",
  "right",
  "right",
  "wrong",
  "right",
  "right",
  "wrong",
  "right",
];

export const REVIEW: readonly AnswerMark[] = [
  "right",
  "wrong",
  "right",
  "right",
  "wrong",
  "almost",
  "right",
  "right",
];

const WRONG_EVERY = 7;

export const MANY: readonly AnswerMark[] = Array.from({ length: 30 }, (_, index) =>
  index % WRONG_EVERY === 3 ? "wrong" : "right",
);

export function BrainPower({ arrives, points }: { arrives: boolean; points: number }) {
  return (
    <Readout label="Brain Power" size="stage">
      {arrives ? (
        <BrainPowerCount points={points} />
      ) : (
        <span className="text-brain-text">+{points}</span>
      )}
    </Readout>
  );
}

export function Answers({ arrives, marks }: { arrives: boolean; marks: readonly AnswerMark[] }) {
  const right = marks.filter((mark) => mark === "right").length;

  return (
    <Readout label={`${right} of ${marks.length} right`} size="stage">
      <AnswerMarks arrives={arrives} marks={marks} />
    </Readout>
  );
}

export function Time({ minutes, label = "studied" }: { label?: string; minutes: number }) {
  return (
    <Readout label={label} size="stage">
      <BigQuantity className="text-[length:inherit]">{`${minutes} min`}</BigQuantity>
    </Readout>
  );
}
