import { cn } from "@zoonk/ui/lib/utils";
import { type HandWay } from "../../drawings/_utils/hand-way";
import { DrawingHand } from "../../drawings/drawing-hand";
import "../../drawings/drawing.css";

type Point = HandWay[number];

const HERE: Point = { x: 0, y: 0 };
const STILL = [HERE, HERE] as const;

/**
 * The hand of a drawn lesson over a tool built of elements: it shows, once and wordlessly, what
 * is touched and how. It goes at the first touch. `through` is where it moves from its corner, in
 * pixels; over things to tap, it never rests on the answer.
 */
export function ToolHand({
  className,
  isChoice = false,
  style,
  through = STILL,
}: {
  className?: string;
  /** Over several things to tap, one of which is the answer. */
  isChoice?: boolean;
  style?: React.CSSProperties;
  through?: readonly [Point, Point];
}) {
  return (
    <svg
      aria-hidden="true"
      className={cn("pointer-events-none absolute z-20 size-px overflow-visible", className)}
      data-slot="tool-hand"
      style={style}
    >
      <DrawingHand isChoice={isChoice} way={[HERE, ...through]} />
    </svg>
  );
}
