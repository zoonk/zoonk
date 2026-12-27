import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { type HandWay } from "./_utils/hand-way";

/** A hand whose fingertip is at 0, 0. */
const HAND =
  "M0 0a2 2 0 0 0-2 2v11l-1.8-1.7a2 2 0 0 0-2.8 2.8l3.6 3.6c1.5 1.5 3.2 2.3 6 2.3h3a8 8 0 0 0 8-8V9a2 2 0 0 0-4 0V8a2 2 0 0 0-4 0V7a2 2 0 0 0-4 0V2a2 2 0 0 0-2-2Z";

const FINGERS = "M2 8V7M6 9V7M10 9.5V8";

const SIZE = 1.35;
/** From the middle of what it touches, so that stays in sight. */
const AWAY = { x: 3, y: 5 };

/** Shows once, wordlessly, that this drawing is touched, and how: it goes when somebody does it. */
export function DrawingHand({
  isChoice,
  way: [first, second, last],
}: {
  /** Several things to tap: standing still over one of them would point at an answer. */
  isChoice: boolean;
  way: HandWay;
}) {
  const style: CSSPropertiesWithVariables = {
    "--hand-x1": `${second.x - first.x}px`,
    "--hand-x2": `${last.x - first.x}px`,
    "--hand-y1": `${second.y - first.y}px`,
    "--hand-y2": `${last.y - first.y}px`,
  };

  return (
    <g
      className={cn("pointer-events-none", isChoice && "motion-reduce:hidden")}
      data-slot="drawing-hand"
      transform={`translate(${first.x + AWAY.x} ${first.y + AWAY.y})`}
    >
      <g className="drawing-hand" style={style}>
        <path
          className="fill-background stroke-foreground"
          d={HAND}
          strokeLinejoin="round"
          strokeWidth={1.3}
          transform={`scale(${SIZE})`}
        />
        <path
          className="stroke-foreground fill-none"
          d={FINGERS}
          strokeLinecap="round"
          strokeWidth={1.3}
          transform={`scale(${SIZE})`}
        />
      </g>
    </g>
  );
}
