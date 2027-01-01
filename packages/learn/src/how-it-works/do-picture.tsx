import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { PaperDesk } from "./paper-desk";

const BLOCK = { gap: 4, height: 11, width: 46 };
const STEP = BLOCK.height + BLOCK.gap;
const FLOOR = 138;
const PILE_X = [24, 97, 170] as const;
const KEPT = [4, 6, 6] as const;
/** The last pile's two extra blocks, which even the piles out. */
const MOVED = [4, 5] as const;
const TALLEST = 8;
const EVEN = 6;

const topOf = (row: number) => FLOOR - (row + 1) * STEP;

const HAND_TRAVEL: CSSPropertiesWithVariables = {
  "--travel-x": `${PILE_X[2] - PILE_X[0]}px`,
  "--travel-y": `${-(TALLEST - EVEN) * STEP}px`,
};

function VideoPaper() {
  return (
    <div className="bg-(--school-sheet) w-[14.5em] max-w-full rounded-[0.7em] border-[0.14em] border-current">
      <div className="grid h-[7.6em] place-items-center">
        <svg className="size-[3em]" viewBox="0 0 24 24">
          <circle cx="12" cy="12" fill="none" r="10.6" stroke="currentColor" strokeWidth="1.1" />
          <path d="M9.8 7.9v8.2l6.5-4.1z" fill="currentColor" />
        </svg>
      </div>
      <div className="flex items-center gap-[0.6em] px-[0.8em] pb-[0.7em]">
        <span className="relative h-[0.14em] flex-1 bg-current">
          <span className="absolute start-0 top-1/2 size-[0.6em] -translate-y-1/2 rounded-full bg-(--school-pen)" />
        </span>
        <span className="font-mono text-[0.8em] leading-none">52:10</span>
      </div>
    </div>
  );
}

function Block({ row, tone = "still", x }: { row: number; tone?: "moved" | "still"; x: number }) {
  return (
    <rect
      className={tone === "moved" ? "fill-viz-accent" : "fill-foreground/18"}
      height={BLOCK.height}
      rx="3"
      width={BLOCK.width}
      x={x}
      y={topOf(row)}
    />
  );
}

/** The learner's finger, on the blocks it moved. */
function Hand() {
  return (
    <g
      className="fill-background stroke-foreground animate-travel"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.6"
      style={HAND_TRAVEL}
      transform={`translate(${PILE_X[0] + BLOCK.width - 14} ${topOf(EVEN - 1) + 6}) scale(1.35)`}
    >
      <path d="M8 13V4.5a1.7 1.7 0 0 1 3.4 0V11l5.4 1.1a2.6 2.6 0 0 1 2.1 2.9l-.7 4.6a3 3 0 0 1-3 2.6H11a4 4 0 0 1-3.2-1.6l-3.6-4.9a1.7 1.7 0 0 1 2.6-2.2z" />
    </g>
  );
}

/** A lesson's drawing: the tallest pile gives to the shortest until all three are even. */
function PilesDrawing() {
  const [first, , last] = PILE_X;

  return (
    <svg className="mx-auto h-[10.5em] max-w-full" viewBox="0 0 240 156">
      {PILE_X.flatMap((x, pile) =>
        Array.from({ length: KEPT[pile] ?? 0 }, (_, row) => (
          <Block key={`${x}-${row}`} row={row} x={x} />
        )),
      )}
      {MOVED.map((row, index) => {
        const style: CSSPropertiesWithVariables = {
          "--travel-x": `${last - first}px`,
          "--travel-y": `${-(TALLEST - MOVED.length + index - row) * STEP}px`,
        };

        return (
          <g className="animate-travel" key={row} style={style}>
            <Block row={row} tone="moved" x={first} />
          </g>
        );
      })}
      <Hand />
      <line
        className="stroke-viz-highlight"
        strokeDasharray="5 5"
        strokeLinecap="round"
        strokeWidth="2"
        x1="10"
        x2="230"
        y1={topOf(EVEN - 1) - BLOCK.gap}
        y2={topOf(EVEN - 1) - BLOCK.gap}
      />
      <line
        className="stroke-foreground/25"
        strokeLinecap="round"
        strokeWidth="2"
        x1="10"
        x2="230"
        y1={FLOOR + 1}
        y2={FLOOR + 1}
      />
    </svg>
  );
}

/** Watching someone explain, and moving it yourself. */
export function DoPicture({
  className,
  turned = true,
}: {
  className?: string;
  turned?: boolean;
}) {
  return (
    <PaperDesk card={turned && <PilesDrawing />} className={className}>
      <VideoPaper />
    </PaperDesk>
  );
}
