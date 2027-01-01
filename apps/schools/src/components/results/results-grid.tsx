"use client";

import { KindPicture, SubjectPicture } from "@/components/look/picture";
import { type Results } from "@zoonk/core/schools/results/see-results";
import { ProgressRing } from "@zoonk/learn/_components/progress-ring";
import { LearnLink } from "@zoonk/learn/learn-link";
import { cn } from "@zoonk/ui/lib/utils";
import { isLow } from "./low";

export type GridCell = {
  gradeKey: string;
  /** Null where there's nothing more to open. */
  href: string | null;
  /** Nothing was answered there, and it opens on how they write. */
  isWriting?: boolean;
  /** Its number in words, for who hears the page. */
  label: string;
  /** Its share drawn around it, with these words under it: how many of the students, and never how well. */
  ring?: string;
  share: number | null;
  subjectKey: string;
  /** Its number. Empty where too few students would be behind it. */
  value: string;
  /** What it was before, in gray under it. */
  was?: string;
};

const SQUARE_CLASS =
  "flex min-h-16 min-w-0 flex-col items-center justify-center rounded-xl px-1 text-center sm:min-h-20";

const NONE = "–";

const RING_CLASS =
  "relative flex min-w-0 flex-col items-center gap-1 self-start rounded-xl py-1 text-center outline-none";

/** How many of a grade did something. None of it is low: a class nobody gave anything isn't behind. */
function RingSquare({
  cell: { href, label, ring, share, value },
  name,
}: {
  cell: GridCell;
  name: string;
}) {
  const drawn = (
    <>
      <span className="sr-only">{`${name}, ${label}`}</span>
      <ProgressRing className="size-15 sm:size-19" share={share ?? 0}>
        <span className="text-sm font-semibold tracking-tight tabular-nums sm:text-lg">
          {value}
        </span>
      </ProgressRing>
      <span aria-hidden="true" className="text-muted-foreground text-xs text-balance tabular-nums">
        {ring}
      </span>
    </>
  );

  return href ? (
    <LearnLink
      className={cn(
        RING_CLASS,
        "hover:bg-muted/70 focus-visible:ring-ring/50 press focus-visible:ring-[3px]",
      )}
      href={href}
    >
      {drawn}
    </LearnLink>
  ) : (
    <div className={RING_CLASS}>{drawn}</div>
  );
}

/** One grade in one subject. What's low is the one thing with a color, and with no test it's a dash. */
function Square({ cell, name }: { cell: GridCell | undefined; name: string }) {
  if (!cell || (cell.share === null && !cell.isWriting)) {
    return (
      <span
        aria-label={[name, cell?.label ?? NONE].join(", ")}
        className={cn(SQUARE_CLASS, "bg-muted/40 text-muted-foreground text-xl")}
        role="img"
      >
        {NONE}
      </span>
    );
  }

  const { href, isWriting, label, ring, share, value, was } = cell;

  if (ring !== undefined || !href) {
    return <RingSquare cell={cell} name={name} />;
  }

  return (
    <LearnLink
      className={cn(
        SQUARE_CLASS,
        "focus-visible:ring-ring/50 press outline-none focus-visible:ring-[3px]",
        isLow(share) ? "bg-kind-review/15 hover:bg-kind-review/25" : "bg-muted/70 hover:bg-muted",
      )}
      data-low={isLow(share) || undefined}
      href={href}
    >
      <span className="sr-only">{`${name}, ${label}`}</span>
      {isWriting ? (
        <KindPicture className="size-8 sm:size-10" kind="writing" />
      ) : (
        <span
          aria-hidden="true"
          className="text-lg font-semibold tracking-tight tabular-nums sm:text-2xl"
        >
          {value}
        </span>
      )}
      {was && (
        <span aria-hidden="true" className="text-muted-foreground text-xs tabular-nums">
          {was}
        </span>
      )}
    </LearnLink>
  );
}

/** This many whole grade names fit on a phone. More are numbers. */
const FEW_GRADES = 3;

/** Every grade in every subject, in the school's or the town's own order. */
export function ResultsGrid({
  cells,
  grades,
  languages,
  say,
  subjects,
}: Pick<Results, "grades" | "languages" | "subjects"> & {
  cells: readonly GridCell[];
  say: (name: Results["grades"][number]["name"]) => string;
}) {
  const byPlace = new Map(cells.map((cell) => [`${cell.gradeKey}:${cell.subjectKey}`, cell]));

  const hasRings = cells.some(({ ring }) => ring !== undefined);
  // A ring's column has room for a whole name, however many there are.
  const hasNames = hasRings || grades.length <= FEW_GRADES;

  const columns = {
    gridTemplateColumns: `minmax(4.5rem, 13rem) repeat(${grades.length}, minmax(${hasRings ? "4.75rem" : "3.25rem"}, 1fr))`,
  };

  return (
    <div className="scroll-fade-x -mx-bleed px-bleed relative flex flex-col gap-1.5 overflow-x-auto pb-1 sm:gap-2">
      <div
        aria-hidden="true"
        className="text-muted-foreground grid gap-1.5 text-center text-sm sm:gap-2"
        style={columns}
      >
        <span />
        {grades.map(({ key, name, short }) => (
          <span className="truncate" key={key}>
            {hasNames ? (
              say(name)
            ) : (
              <>
                <span className="lg:hidden">{short}</span>
                <span className="max-lg:hidden">{say(name)}</span>
              </>
            )}
          </span>
        ))}
      </div>
      {subjects.map(({ key: subjectKey, name }) => (
        <section className="grid items-center gap-1.5 sm:gap-2" key={subjectKey} style={columns}>
          <span className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
            <SubjectPicture
              className="size-8 shrink-0 sm:size-11"
              languages={languages}
              subjectKey={subjectKey}
            />
            <h3 className="long-words text-xs font-medium text-balance wrap-anywhere sm:text-base">
              {say(name)}
            </h3>
          </span>
          {grades.map((grade) => (
            <Square
              cell={byPlace.get(`${grade.key}:${subjectKey}`)}
              key={grade.key}
              name={[say(name), say(grade.name)].join(", ")}
            />
          ))}
        </section>
      ))}
    </div>
  );
}
