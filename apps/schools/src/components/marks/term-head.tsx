"use client";
import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import { Button } from "@zoonk/ui/components/button";
import { HorizontalScroll } from "@zoonk/ui/components/horizontal-scroll";
import { cn } from "@zoonk/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { CountMark } from "../look/count-mark";
import { MarksHead } from "./marks-table";
import { type GradeColumn, type GradeStudent, getCellScale } from "./sheet-view";
import { type OpenedSheet } from "./term-table";
import { useMissingName } from "./use-missing-name";

type Choices = {
  active: string | null | undefined;
  columns: readonly GradeColumn[];
  overall: string | null;
};
/** A column's name, which opens what it is for whoever may change it. */
function ColumnHead({
  column,
  isWide,
  selected,
  scale,
  onOpen,
}: {
  column: GradeColumn;
  isWide: boolean;
  selected: boolean;
  scale: string | null;
  onOpen: (() => void) | null;
}) {
  return (
    <MarksHead
      className={cn(
        "px-1 text-end font-medium",
        !selected && "portrait:max-md:hidden",
        isWide ? "w-40 min-w-32" : "w-32 min-w-24",
      )}
    >
      {onOpen ? (
        <Button
          aria-haspopup="dialog"
          className="text-muted-foreground h-auto max-w-36 min-w-0 px-2 text-sm focus-visible:ring-inset"
          onClick={onOpen}
          variant="ghost"
        >
          <span className="truncate">{column.title}</span>
        </Button>
      ) : (
        <span className="text-muted-foreground ms-auto block max-w-36 truncate px-2 text-xs">
          {column.title}
        </span>
      )}
      {scale && <span className="text-muted-foreground block px-2 pb-2 text-xs">{scale}</span>}
    </MarksHead>
  );
}

function AddColumn({ onOpen }: { onOpen: () => void }) {
  const t = useExtracted();

  return (
    <Button
      aria-haspopup="dialog"
      aria-label={t({
        description: "On a button. Adds something a class is graded on, such as a quiz.",
        message: "Add something to grade",
      })}
      className="focus-visible:ring-inset"
      icon={<PlusIcon aria-hidden="true" />}
      onClick={onOpen}
      size="icon"
      variant="ghost"
    />
  );
}

/** On a phone one column shows at a time. Each says how many of its grades are missing, where they'd be written. */
export function ColumnTabs({
  active,
  columns,
  countMissing,
  overall,
  onAdd,
  onPick,
}: Choices & {
  countMissing: (id: string) => number;
  onAdd: (() => void) | null;
  onPick: (id: string | null) => void;
}) {
  const t = useExtracted();
  const nameMissing = useMissingName();

  return (
    columns.length > 0 && (
      <HorizontalScroll
        className="hidden portrait:max-md:block"
        labels={{ left: t("Scroll left"), right: t("Scroll right") }}
      >
        <div className="flex w-max items-center gap-1 px-(--scroll-inset) *:whitespace-nowrap">
          {overall && (
            <Button
              aria-pressed={active === null}
              onClick={() => onPick(null)}
              variant={active === null ? "secondary" : "ghost"}
            >
              {overall}
            </Button>
          )}
          {columns.map(({ id, title }) => {
            const missing = countMissing(id);

            return (
              <Button
                key={id}
                aria-pressed={active === id}
                onClick={() => onPick(id)}
                variant={active === id ? "secondary" : "ghost"}
              >
                {title}
                {missing > 0 && (
                  <CountMark
                    // No taller than the words beside it, so every button of the row is one height.
                    className="-my-1"
                    count={missing}
                    label={nameMissing(missing)}
                    tone="needed"
                  />
                )}
              </Button>
            );
          })}
          {onAdd && <AddColumn onOpen={onAdd} />}
        </div>
      </HorizontalScroll>
    )
  );
}

export function TermHead({
  active,
  columns,
  grades,
  students,
  term,
  overall,
  onOpen,
}: Choices & {
  grades: SeenGrades;
  students: readonly GradeStudent[];
  term: SeenGrades["terms"][number];
  onOpen: ((sheet: OpenedSheet) => void) | null;
}) {
  const t = useExtracted();
  const { scales } = grades;
  /** Words take more room than a number, or than a habit's letter. */
  const isWide = ({ kind }: GradeColumn) =>
    kind !== "habit" && Object.values(scales).some((scale) => scale.kind === "levels");

  const outOf = (column: GradeColumn) => {
    const limits = new Set(
      students
        .map((student) => getCellScale({ grades, kind: column.kind, student, termKey: term.key }))
        .map((scale) => (scale?.kind === "number" ? scale.max : null)),
    );

    const [max] = limits;
    return max && limits.size === 1 ? t("Out of {max, number}", { max }) : null;
  };

  return (
    <>
      {columns.map((column) => (
        <ColumnHead
          column={column}
          selected={active === column.id}
          scale={outOf(column)}
          isWide={isWide(column)}
          key={column.id}
          onOpen={onOpen ? () => onOpen({ column, is: "column" }) : null}
        />
      ))}
      {onOpen && (
        <MarksHead className="w-11 ps-1 text-end font-medium portrait:max-md:hidden">
          <AddColumn onOpen={() => onOpen({ is: "add" })} />
        </MarksHead>
      )}
      {overall && (
        <MarksHead
          className={cn(
            "text-muted-foreground w-28 px-2 text-end text-sm font-medium",
            active && "portrait:max-md:hidden",
          )}
        >
          {/* A phone's chosen tab already says it. */}
          <span className="portrait:max-md:sr-only">{overall}</span>
        </MarksHead>
      )}
    </>
  );
}
