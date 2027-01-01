"use client";

import { SubjectPicture } from "@/components/look/picture";
import { type Results } from "@zoonk/core/schools/results/see-results";
import { LearnLink } from "@zoonk/learn/learn-link";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { isLow } from "./low";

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
  /** What it was before, in gray under it. */
  was?: string;
};

const SQUARE_CLASS =
  "flex min-h-16 min-w-0 flex-col items-center justify-center rounded-xl px-1 text-center sm:min-h-20";

const NONE = "–";

/** One grade in one subject. What's low is the one thing with a color, and with no test it's a dash. */
function Square({ cell, name }: { cell: GridCell | undefined; name: string }) {
  const t = useExtracted();

  if (!cell || (cell.share === null && !cell.isWriting)) {
    return (
      <span
        aria-label={[name, cell?.label ?? NONE].join(", ")}
        className={cn(SQUARE_CLASS, "bg-muted/40 text-muted-foreground")}
        role="img"
      >
        {NONE}
      </span>
    );
  }

  const { href, isWriting, label, share, value, was } = cell;

  return (
    <LearnLink
      aria-label={`${name}, ${label}`}
      className={cn(
        SQUARE_CLASS,
        "focus-visible:ring-ring/50 press outline-none focus-visible:ring-[3px]",
        isLow(share) ? "bg-kind-review/15 hover:bg-kind-review/25" : "bg-muted/70 hover:bg-muted",
      )}
      data-low={isLow(share) || undefined}
      href={href}
    >
      {isWriting ? (
        <span className="text-muted-foreground max-w-full truncate text-xs font-medium sm:text-sm">
          {t({
            description:
              "In the results of one grade in a language, where nobody answered a question and students wrote texts. Opens how they write.",
            message: "Writing",
          })}
        </span>
      ) : (
        <span className="text-lg font-semibold tracking-tight tabular-nums sm:text-2xl">
          {value}
        </span>
      )}
      {was && <span className="text-muted-foreground text-xs tabular-nums">{was}</span>}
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
  const isFew = grades.length <= FEW_GRADES;
  const byPlace = new Map(cells.map((cell) => [`${cell.gradeKey}:${cell.subjectKey}`, cell]));

  const columns = {
    gridTemplateColumns: `minmax(4.5rem, 13rem) repeat(${grades.length}, minmax(3.25rem, 1fr))`,
  };

  return (
    <div className="scroll-fade-x -mx-bleed px-bleed flex flex-col gap-1.5 overflow-x-auto pb-1 sm:gap-2">
      <div
        aria-hidden="true"
        className="text-muted-foreground grid gap-1.5 text-center text-sm sm:gap-2"
        style={columns}
      >
        <span />
        {grades.map(({ key, name, short }) => (
          <span className="truncate" key={key}>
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
      </div>
      {subjects.map(({ key: subjectKey, name }) => (
        <section className="grid items-center gap-1.5 sm:gap-2" key={subjectKey} style={columns}>
          <span className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
            <SubjectPicture
              className="size-8 shrink-0 sm:size-11"
              languages={languages}
              subjectKey={subjectKey}
            />
            <h3 className="long-words text-xs font-medium wrap-anywhere sm:text-base">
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
