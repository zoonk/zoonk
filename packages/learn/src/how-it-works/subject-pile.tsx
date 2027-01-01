import { cn } from "@zoonk/ui/lib/utils";
import { LOOSE_CARD, TextLine } from "./drawing-parts";

/** The heap's size, in `em`. */
const PILE = { height: 19.5, width: 19 } as const;

/** Where each one lies, in `em` from the heap's corner, and its tilt; the last ones lie on top. */
const UNREAD_SPOTS = [
  { left: 8, tilt: -3, top: 0, width: 6 },
  { left: 13.6, tilt: 7, top: 1.9, width: 5.4 },
  { left: 0, tilt: 4, top: 4.7, width: 5 },
  { left: 13.8, tilt: -5, top: 6.9, width: 5.2 },
  { left: 0, tilt: -6, top: 9, width: 5 },
  { left: 13.4, tilt: 4, top: 12.1, width: 5.6 },
  { left: 0.2, tilt: 5, top: 13.8, width: 5 },
  { left: 8.4, tilt: -2, top: 17.3, width: 7 },
] as const;

/** A subject's spot is from the side it lies on, so a long name runs across the heap instead of out of it. */
const SPOTS = [
  { inset: 0.8, side: "left", tilt: -6, top: 0.6 },
  { inset: 2.2, side: "right", tilt: 4, top: 3.5 },
  { inset: 2.2, side: "left", tilt: 2, top: 6.2 },
  { inset: 1.6, side: "right", tilt: -5, top: 8.8 },
  { inset: 1.6, side: "left", tilt: -3, top: 11.3 },
  { inset: 0.6, side: "right", tilt: 5, top: 13.6 },
  { inset: 2.8, side: "left", tilt: 3, top: 16.1 },
] as const;

/** Where a subject's row stands in the list the heap turns into (`WorthList`), in the heap's `em`. */
const ROW = { height: 2.68, left: 0.7, top: 1.35 } as const;

const NO_NAMES: readonly string[] = [];

const PILL = cn(LOOSE_CARD, "absolute flex items-center justify-center rounded-full");

/** The way from a spot to a row; from the right, a pill of any length lands on its left edge. */
function toRow({ inset, side, top }: (typeof SPOTS)[number], row: number): string {
  const across =
    side === "left" ? `${ROW.left - inset}em` : `calc(100% + ${ROW.left + inset - PILE.width}em)`;

  return `${across} ${ROW.top + row * ROW.height - top}em`;
}

/**
 * Everything an exam covers, in a heap: its subjects where they're known, among ones nobody can read.
 * `sorted` sends each subject to its row, in that order.
 */
export function SubjectPile({
  sorted = NO_NAMES,
  subjects = NO_NAMES,
}: {
  sorted?: readonly string[];
  subjects?: readonly string[];
}) {
  return (
    <div className="relative" style={{ height: `${PILE.height}em`, width: `${PILE.width}em` }}>
      {UNREAD_SPOTS.map(({ left, tilt, top, width }) => (
        <span
          className={cn(PILL, "h-[2.3em] px-[1em] opacity-70")}
          key={`${left}-${top}`}
          style={{ left: `${left}em`, rotate: `${tilt}deg`, top: `${top}em`, width: `${width}em` }}
        >
          <TextLine width={100} />
        </span>
      ))}
      {SPOTS.map((spot, index) => {
        const subject = subjects[index];
        const row = subject ? sorted.indexOf(subject) : -1;
        const isSorted = row >= 0;

        return (
          <span
            className={cn(
              PILL,
              "duration-settle h-[2.7em] max-w-[15.5em] min-w-[7em] px-[1.1em] transition-[translate,rotate] ease-out",
            )}
            key={spot.top}
            style={{
              [spot.side]: `${spot.inset}em`,
              rotate: `${isSorted ? 0 : spot.tilt}deg`,
              top: `${spot.top}em`,
              translate: isSorted ? toRow(spot, row) : undefined,
            }}
          >
            {subject ? (
              <span className="truncate font-semibold">{subject}</span>
            ) : (
              <TextLine className="bg-foreground/25" width={100} />
            )}
          </span>
        );
      })}
    </div>
  );
}
