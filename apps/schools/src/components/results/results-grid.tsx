"use client";

import { type ResultCell, type Results } from "@zoonk/core/schools/results/see-results";
import { useFormatShare } from "@zoonk/learn/_utils/percent";
import { LearnLink } from "@zoonk/learn/learn-link";
import { cn } from "@zoonk/ui/lib/utils";
import { getSquarePath } from "./results-path";
import { useChangeText, useShareWords } from "./use-change-text";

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

function Square({ cell, href, label }: { cell: ResultCell; href: string; label: string }) {
  const toShare = useFormatShare();
  const toChange = useChangeText();
  const change = toChange(cell);

  return (
    <LearnLink
      aria-label={label}
      className="focus-visible:ring-ring/50 min-w-0 rounded-lg transition-opacity outline-none hover:opacity-80 focus-visible:ring-[3px]"
      href={href}
    >
      <span
        className="bg-muted text-foreground flex h-14 flex-col justify-end gap-x-2 rounded-lg px-1.5 py-1.5 font-mono text-xs tabular-nums forced-color-adjust-none sm:h-16 sm:flex-row sm:items-end sm:justify-start sm:px-3 sm:py-2.5"
        style={cell.share === null ? undefined : { background: toFill(cell.share) }}
      >
        {cell.share !== null && <span className="font-medium">{toShare(cell.share)}</span>}
        {change && <span className="max-sm:hidden">{change}</span>}
      </span>
    </LearnLink>
  );
}

/** This many whole grade names fit on a phone. More are numbers. */
const FEW_GRADES = 3;

/** Every grade in every subject, in the school's own order: darker is further. */
export function ResultsGrid({
  results,
  say,
  schoolId,
}: {
  results: Results;
  say: (name: Results["grades"][number]["name"]) => string;
  schoolId: string;
}) {
  const toWords = useShareWords();
  const { cells, grades, measure, subjects, termKey } = results;
  const isFew = grades.length <= FEW_GRADES;
  const byPlace = new Map(cells.map((cell) => [`${cell.gradeKey}:${cell.subjectKey}`, cell]));
  const columns = { gridTemplateColumns: `repeat(${grades.length}, minmax(2.5rem, 1fr))` };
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
                  href={getSquarePath({
                    gradeKey: grade.key,
                    measure,
                    schoolId,
                    subjectKey,
                    termKey,
                  })}
                  key={grade.key}
                  label={[say(name), say(grade.name), toWords(cell)].join(", ")}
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
