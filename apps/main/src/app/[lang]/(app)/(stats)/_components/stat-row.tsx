import {
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";

/** As on Apple, a stacked value starts under its label and the drawing gives way. */
const DRAWING_CLASS = "w-20 shrink-0 @max-2xs:w-14 stacked:hidden";

/**
 * A stat on Statistics: its mark, its name, its fact drawn small, and its value, opening its page.
 * A mark that already draws the fact, such as the Energy battery, needs no `children`.
 */
export function StatRow({
  children,
  description,
  href,
  mark,
  title,
  value,
}: {
  /** The fact drawn small: a `StatRowMeter`, `StatRowBars` or `StatRowDays`. */
  children?: React.ReactNode;
  description?: React.ReactNode;
  href?: string;
  mark: React.ReactNode;
  title: React.ReactNode;
  /** "–" while there's nothing to show. */
  value: React.ReactNode;
}) {
  const content = (
    <>
      <ListRowLeading className="w-6 [&_.lucide]:size-3.5">{mark}</ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className="[&:lang(ja)]:[word-break:auto-phrase]">{title}</ListRowTitle>
          {description && <ListRowDescription>{description}</ListRowDescription>}
        </ListRowContent>
        <ListRowTrailing className="gap-3">
          {children}
          <span className="text-foreground stacked:text-start min-w-12 text-end font-medium">
            {value}
          </span>
        </ListRowTrailing>
      </ListRowBody>
    </>
  );

  return href ? (
    <ListRowLink className="@max-2xs:gap-2" href={href} prefetch>
      {content}
    </ListRowLink>
  ) : (
    <ListRow className="@max-2xs:gap-2">{content}</ListRow>
  );
}

/** `share` is 0 to 1; with none, the empty track. */
export function StatRowMeter({ className, share }: { className: string; share: number | null }) {
  return (
    <Meter as="span" className={DRAWING_CLASS}>
      {share !== null && <MeterFill as="span" className={className} share={share} />}
    </Meter>
  );
}

const BAR_HEIGHT_PX = 18;
const BAR_FLOOR_PX = 5;
/** A week of grey bars, uneven so it still reads as a chart before there are answers. */
// oxlint-disable-next-line no-magic-numbers -- the shape of an empty week, drawn
const EMPTY_BAR_SHARES = [0.6, 0.3, 0.5, 0.35, 0.8, 0.5, 0.4] as const;

function barClass({ best, empty }: { best: boolean; empty: boolean }) {
  if (empty) {
    return "bg-surface-3";
  }

  return best ? "bg-success" : "bg-success/35";
}

/**
 * Seven bars, one a weekday, scaled from the lowest share to the highest, with the best ones solid.
 * With no shares, grey bars stand in for the week to come.
 */
export function StatRowBars({ best, shares }: { best: number[]; shares: (number | null)[] }) {
  const known = shares.filter((share) => share !== null);
  const low = Math.min(...known);
  const range = Math.max(...known) - low;
  const empty = known.length === 0;

  return (
    <span aria-hidden="true" className={cn(DRAWING_CLASS, "flex h-5 items-end justify-between")}>
      {(empty ? EMPTY_BAR_SHARES : shares).map((share, index) => {
        const scaled = empty || range === 0 ? (share ?? 0) : ((share ?? low) - low) / range;
        const height = BAR_FLOOR_PX + scaled * (BAR_HEIGHT_PX - BAR_FLOOR_PX);

        return (
          <span
            className={cn(
              "w-1.5 rounded-xs",
              barClass({ best: best.includes(index), empty: empty || share === null }),
            )}
            // oxlint-disable-next-line react/no-array-index-key -- one bar per weekday, in order
            key={index}
            style={{ height }}
          />
        );
      })}
    </span>
  );
}

/** The last seven days as squares, oldest first, each shaded as the Activity calendar shades it. */
export function StatRowDays({ classes }: { classes: string[] }) {
  return (
    <span aria-hidden="true" className={cn(DRAWING_CLASS, "flex items-center justify-between")}>
      {classes.map((className, index) => (
        <span
          className={cn("size-2.5 rounded-xs", className)}
          // oxlint-disable-next-line react/no-array-index-key -- one square per day, in order
          key={index}
        />
      ))}
    </span>
  );
}
