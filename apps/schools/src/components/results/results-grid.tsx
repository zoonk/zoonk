"use client";

import { type Results } from "@zoonk/core/schools/results/see-results";
import { LearnLink } from "@zoonk/learn/learn-link";
import { cn } from "@zoonk/ui/lib/utils";
import { PenLineIcon } from "lucide-react";

/** Hardly any group is under half or over nine in ten, so the shades are for what's between. */
const FLOOR = 0.5;
const TOP = 0.9;
const LIGHTEST = 14;
const DARKEST = 45;

function toFill(share: number): string {
  const depth = Math.min(1, Math.max(0, (share - FLOOR) / (TOP - FLOOR)));
  const color = Math.round(LIGHTEST + depth * (DARKEST - LIGHTEST));
  return `color-mix(in oklab, var(--success) ${color}%, var(--background))`;
}

export type GridCell = {
  gradeKey: string;
  href: string;
  /** Nothing was answered there, and it opens on how they write. */
  isWriting?: boolean;
  /** Its number in words, for who hears the page. */
  label: string;
  share: number | null;
  subjectKey: string;
  /** Its number. Empty where too few students would be behind it. */
  value: string;
  /** What it was before, in gray beside it. */
  was?: string;
};

function Square({
  cell: { href, isWriting, label, share, value, was },
  isWide,
  name,
}: {
  cell: GridCell;
  /** Words fit in it on a phone too. */
  isWide: boolean;
  name: string;
}) {
  const box = (
    <span
      className="bg-muted text-foreground flex h-14 flex-col justify-end gap-x-2 rounded-lg px-1.5 py-1.5 font-mono text-xs tabular-nums forced-color-adjust-none sm:h-16 sm:flex-row sm:items-end sm:justify-start sm:px-3 sm:py-2.5"
      style={share === null ? undefined : { background: toFill(share) }}
    >
      {value && <span className="font-medium">{value}</span>}
      {was && <span className="text-foreground/65">{was}</span>}
      {isWriting && !isWide && <PenLineIcon aria-hidden="true" className="size-4 sm:hidden" />}
      {!value && (
        <span
          className={cn("text-muted-foreground line-clamp-2 font-sans", !isWide && "max-sm:hidden")}
        >
          {label}
        </span>
      )}
    </span>
  );

  // Too few students to say how they did, so there's nothing to open either.
  if (share === null && !isWriting) {
    return (
      <span aria-label={`${name}, ${label}`} className="min-w-0" role="img">
        {box}
      </span>
    );
  }

  return (
    <LearnLink
      aria-label={`${name}, ${label}`}
      className="focus-visible:ring-ring/50 min-w-0 rounded-lg transition-opacity outline-none hover:opacity-80 focus-visible:ring-[3px]"
      href={href}
    >
      {box}
    </LearnLink>
  );
}

/** This many whole grade names fit on a phone. More are numbers. */
const FEW_GRADES = 3;

/** Every grade in every subject, in the school's or the town's own order: darker is further. */
export function ResultsGrid({
  cells,
  grades,
  say,
  subjects,
}: Pick<Results, "grades" | "subjects"> & {
  cells: readonly GridCell[];
  say: (name: Results["grades"][number]["name"]) => string;
}) {
  const isFew = grades.length <= FEW_GRADES;
  const byPlace = new Map(cells.map((cell) => [`${cell.gradeKey}:${cell.subjectKey}`, cell]));
  // A few would be bars across the page, and look like how much of something is done.
  const widest = isFew ? "14rem" : "1fr";
  const columns = { gridTemplateColumns: `repeat(${grades.length}, minmax(2.5rem, ${widest}))` };
  const row = "sm:grid sm:grid-cols-[8rem_minmax(0,1fr)] sm:items-center sm:gap-4";

  return (
    <div className="scroll-fade-x -mx-bleed px-bleed flex flex-col gap-4 overflow-x-auto pb-1 sm:gap-2">
      <div aria-hidden="true" className={row}>
        <span />
        <span className="text-muted-foreground grid gap-1.5 text-sm sm:gap-2" style={columns}>
          {grades.map(({ key, name, short }) => (
            <span className="truncate px-1.5 sm:px-0" key={key}>
              {isFew ? (
                say(name)
              ) : (
                <>
                  <span className="lg:hidden">{short}</span>
                  <span className="max-lg:hidden">{say(name)}</span>
                </>
              )}
            </span>
          ))}
        </span>
      </div>
      {subjects.map(({ key: subjectKey, name }) => (
        <section className={cn("flex flex-col gap-1.5", row)} key={subjectKey}>
          <h2 className="text-sm font-medium wrap-anywhere">{say(name)}</h2>
          <div className="grid gap-1.5 sm:gap-2" style={columns}>
            {grades.map((grade) => {
              const cell = byPlace.get(`${grade.key}:${subjectKey}`);

              return cell ? (
                <Square
                  cell={cell}
                  isWide={isFew}
                  key={grade.key}
                  name={[say(name), say(grade.name)].join(", ")}
                />
              ) : (
                <span key={grade.key} />
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
