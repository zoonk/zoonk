import { cn } from "@zoonk/ui/lib/utils";
import { type ReactNode } from "react";

function TiltedChip({
  children,
  className,
  left,
  right,
  top,
  turn,
}: {
  children: ReactNode;
  className?: string;
  left?: number;
  right?: number;
  top: number;
  turn: number;
}) {
  return (
    <span
      className={cn(
        "ring-border bg-card absolute inline-flex h-10 items-center rounded-lg px-3.5 text-[0.9375rem] font-semibold tracking-[-0.01em] whitespace-nowrap ring-1 ring-inset sm:h-12 sm:px-4.5 sm:text-lg",
        className,
      )}
      style={{
        left: left === undefined ? undefined : `${left}%`,
        right: right === undefined ? undefined : `${right}%`,
        top: `${top}%`,
        transform: `rotate(${turn}deg)`,
      }}
    >
      {children}
    </span>
  );
}

/** Spots for a heap of chips, in percent of the heap and degrees, so every heap lies the same way. */
const HEAP_SPOTS = [
  { left: 2, top: 2, turn: -7 },
  { left: 40, top: -2, turn: 5 },
  { left: 66, top: 11, turn: -4 },
  { left: 14, top: 15, turn: 9 },
  { left: 44, top: 19, turn: -11 },
  { left: -2, top: 29, turn: 3 },
  { left: 70, top: 28, turn: 8 },
  { left: 22, top: 34, turn: -5 },
  { left: 58, top: 42, turn: 6 },
  { left: 2, top: 47, turn: -9 },
  { left: 34, top: 50, turn: 4 },
  { left: 62, top: 57, turn: -6 },
  { left: 14, top: 61, turn: 12 },
  { left: 42, top: 65, turn: -3 },
  { left: -1, top: 72, turn: 5 },
  { left: 46, top: 77, turn: 7 },
  { left: 20, top: 81, turn: -8 },
];

const HEAP_MUTED_EVERY = 4;
const HEAP_FAINT_EVERY = 5;

/** A short list takes every other spot or so, so it fills the whole heap instead of its top. */
function spreadIndex({ count, index, spots }: { count: number; index: number; spots: number }) {
  return count < spots && count > 1 ? Math.round((index * (spots - 1)) / (count - 1)) : index;
}

/** Where a chip in the right half would start if it were a typical topic's width, in percent. */
const RIGHT_HALF = 55;
const TYPICAL_CHIP = 24;

/** A chip in the right half hangs from the right edge, so a long name grows inward, never off. */
function anchorSpot(spot: HeapSpot): { left?: number; right?: number } {
  if (spot.left === undefined || spot.left < RIGHT_HALF) {
    return { left: spot.left, right: spot.right };
  }

  return { right: Math.max(0, 100 - spot.left - TYPICAL_CHIP) };
}

type HeapSpot = { left?: number; right?: number; top: number; turn: number };

function HeapChips({
  className,
  spots,
  words,
}: {
  className?: string;
  spots: readonly HeapSpot[];
  words: readonly string[];
}) {
  return (
    <div className={cn("relative h-full", className)}>
      {words.slice(0, spots.length).map((word, index) => {
        const spot = spots[spreadIndex({ count: words.length, index, spots: spots.length })] ?? {
          left: 0,
          top: 0,
          turn: 0,
        };

        return (
          <TiltedChip
            className={cn(
              index % HEAP_MUTED_EVERY === 1 && "bg-muted",
              index % HEAP_FAINT_EVERY === HEAP_FAINT_EVERY - 2 && "text-muted-foreground",
            )}
            key={word}
            {...anchorSpot(spot)}
            top={spot.top}
            turn={spot.turn}
          >
            {word}
          </TiltedChip>
        );
      })}
    </div>
  );
}

/** A phone's narrower heap takes fewer names, spread over the same height, so most stay readable. */
const PHONE_HEAP_MAX = 9;

export function Heap({
  className,
  spots = HEAP_SPOTS,
  words,
}: {
  className?: string;
  spots?: readonly HeapSpot[];
  words: readonly string[];
}) {
  const fewer = words.length > PHONE_HEAP_MAX;

  return (
    <div className={cn("relative h-84 sm:h-108", className)} data-overlap="pile">
      {fewer && (
        <HeapChips className="sm:hidden" spots={spots} words={words.slice(0, PHONE_HEAP_MAX)} />
      )}
      <HeapChips className={cn(fewer && "max-sm:hidden")} spots={spots} words={words} />
    </div>
  );
}

const ROW_SPOTS = [
  { left: 0, top: 0, turn: -4 },
  { right: 0, top: 14, turn: 5 },
  { left: 4, top: 31, turn: 3 },
  { right: 2, top: 46, turn: -6 },
  { left: 0, top: 63, turn: -2 },
  { right: 4, top: 80, turn: 4 },
];

export function ChipRows({ words }: { words: readonly string[] }) {
  return <Heap className="h-76 sm:h-88" spots={ROW_SPOTS} words={words} />;
}

export function Drawing({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("relative mx-auto w-full max-w-xl", className)}>{children}</div>;
}

const WAVE_PATH =
  "M2 11v6 M6 8v12 M10 4v20 M14 9v10 M18 2v24 M22 6v16 M26 10v8 M30 5v18 M34 1v26 M38 8v12 M42 11v6 M46 6v16 M50 3v22 M54 9v10 M58 7v14 M62 10v8 M66 5v18 M70 2v24 M74 8v12 M78 11v6";

export function Wave({
  className,
  tone = "text-foreground/45",
}: {
  className?: string;
  tone?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className={cn("h-7 w-20 shrink-0", tone, className)}
      fill="none"
      preserveAspectRatio="none"
      viewBox="0 0 80 28"
    >
      <path d={WAVE_PATH} stroke="currentColor" strokeLinecap="round" strokeWidth="3" />
    </svg>
  );
}

export function EmptyReply({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "ring-input flex h-18 w-32 items-center justify-center gap-2 self-end rounded-3xl rounded-br-md ring-1 ring-inset sm:h-20 sm:w-36",
        className,
      )}
    >
      <span className="bg-faint size-2.5 rounded-full" />
      <span className="bg-faint size-2.5 rounded-full" />
      <span className="bg-faint size-2.5 rounded-full" />
    </div>
  );
}

const LINE_WIDTHS = [
  { width: 94 },
  { width: 88 },
  { width: 96 },
  { width: 70 },
  { width: 91 },
  { width: 84 },
  { width: 58 },
];

export function TextLines({ className, count }: { className?: string; count: number }) {
  return (
    <span className={cn("flex flex-col gap-2.5", className)}>
      {Array.from({ length: count }, (_, line) => (
        <span
          className="bg-surface-3 block h-1.5 rounded-full"
          key={line}
          style={{ width: `${LINE_WIDTHS[line % LINE_WIDTHS.length]?.width ?? 0}%` }}
        />
      ))}
    </span>
  );
}

export const UNKNOWN = "?";

const WORKDAYS = 5;

/** Monday to Friday, counted from Sunday as 0. */
export const WORKWEEK = Array.from({ length: WORKDAYS }, (_, index) => index + 1);
