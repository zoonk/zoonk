"use client";

import { readStudentTestAction, rereadSheetAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { groupBySkill } from "@zoonk/core/schools/tests/by-skill";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { type StudentSheet } from "@zoonk/core/schools/tests/see-student-test";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { ArrowLeftRightIcon, CheckIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { CameAfter } from "./came-after";
import { LinesSkeleton } from "./lines-skeleton";
import { SkillHeading } from "./skill-heading";
import { SwapSheet } from "./swap-sheet";
import { useTestReasons } from "./use-test-reasons";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

type Student = TestPage["students"][number];
type Row = StudentSheet["rows"][number];

function useStudentTest({
  assignmentId,
  enrollmentId,
}: {
  assignmentId: string;
  enrollmentId: string;
}) {
  const [sheet, setSheet] = useState<StudentSheet | null>(null);

  useEffect(() => {
    let isOver = false;

    void safeAsync(() => readStudentTestAction({ assignmentId, enrollmentId })).then(({ data }) => {
      if (!isOver) {
        setSheet((now) => data ?? now);
      }
    });

    return () => {
      isOver = true;
    };
  }, [assignmentId, enrollmentId]);

  return {
    /** Again, once a row was put right. */
    read: async () => {
      const { data } = await safeAsync(() => readStudentTestAction({ assignmentId, enrollmentId }));
      setSheet((now) => data ?? now);
    },
    sheet,
  };
}

function RowMark({ isRight }: { isRight: boolean | null }) {
  const t = useExtracted();

  if (isRight === null) {
    return <span className="size-4" />;
  }

  return isRight ? (
    <CheckIcon aria-label={t("Right")} className="text-success size-4" role="img" />
  ) : (
    <XIcon
      aria-label={t({ description: "An answer that isn't right.", message: "Got wrong" })}
      className="text-muted-foreground size-4"
      role="img"
    />
  );
}

/** One row of the sheet, in the letters of the paper beside it. On paper, a press says what it really shows. */
function AnswerRow({
  isPaper,
  onPick,
  row: { choice, choices, isRight, number, right, text },
}: {
  isPaper: boolean;
  onPick: (choice: number | null) => void;
  row: Row;
}) {
  const t = useExtracted();

  return (
    <li className="flex items-start gap-3 py-3">
      <span className="text-muted-foreground w-5 shrink-0 font-mono text-sm leading-6 tabular-nums">
        {number}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="text-sm leading-6 wrap-anywhere">
          <ItemLine text={text} />
        </span>
        {choices.length > 0 && (
          <span
            aria-label={t("What they marked on question {number, number}", { number })}
            className="flex gap-1.5"
            role="group"
          >
            {choices.map((_, place) => {
              const isPicked = place === choice;
              const letter = LETTERS[place] ?? "";

              return (
                <button
                  aria-pressed={isPicked}
                  className={cn(
                    "border-input focus-visible:ring-ring/50 flex size-8 items-center justify-center rounded-full border text-xs font-medium outline-none focus-visible:ring-[3px]",
                    isPicked && "bg-foreground text-background border-foreground",
                    !isPicked && place === right && "border-success border-2",
                  )}
                  disabled={!isPaper}
                  key={letter}
                  onClick={() => onPick(isPicked ? null : place)}
                  type="button"
                >
                  {letter}
                </button>
              );
            })}
          </span>
        )}
      </span>
      <span className="flex h-6 items-center">
        <RowMark isRight={isRight} />
      </span>
    </li>
  );
}

/** One skill's questions can be for two codes of an exam. */
function listCodes(rows: readonly Row[]): Row["codes"] {
  return [
    ...new Map(rows.flatMap(({ codes }) => codes.map((one) => [one.code, one] as const))).values(),
  ];
}

/** Their points, then every row under the skill it asks, each with its number on the paper. */
function SheetRows({
  assignmentId,
  enrollmentId,
  isFirst,
  mayChange,
  onRead,
  onSwap,
  sheet,
  shortName,
}: {
  assignmentId: string;
  enrollmentId: string;
  isFirst: boolean;
  mayChange: boolean;
  onRead: () => void;
  onSwap: () => void;
  sheet: StudentSheet;
  shortName: string;
}) {
  const t = useExtracted();
  const { change } = useChange(useTestReasons());

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        {isFirst ? (
          <span />
        ) : (
          <BigQuantity>
            {t({
              description: "A student's points in a test, of how many there were.",
              message: "{got, number} of {of, number}",
              values: { got: sheet.score.got, of: sheet.score.of },
            })}
          </BigQuantity>
        )}
        {sheet.isPaper && mayChange && (
          <Button onClick={onSwap} variant="outline">
            <ArrowLeftRightIcon aria-hidden="true" data-icon="inline-start" />
            {t({
              description:
                "[button] A paper test was read as one student's and is somebody else's. {name} is the student.",
              message: "Not {name}’s paper",
              values: { name: shortName },
            })}
          </Button>
        )}
      </div>
      {sheet.wasGoneMinutes > 0 && (
        <p className="text-muted-foreground text-sm">
          {t(
            "Their screen was off for {minutes, plural, one {# minute} other {# minutes}}. The clock waited.",
            { minutes: sheet.wasGoneMinutes },
          )}
        </p>
      )}
      {groupBySkill(sheet.rows).map(({ questions, skill }) => (
        <section className="flex flex-col gap-1 pt-2" key={skill?.id ?? ""}>
          <SkillHeading
            codes={listCodes(questions)}
            outOf={questions.reduce((sum, { outOf }) => sum + outOf, 0)}
            points={questions.reduce((sum, { points }) => sum + (points ?? 0), 0)}
            skill={skill}
          />
          <ol className="divide-border/60 flex flex-col divide-y">
            {questions.map((row) => (
              <AnswerRow
                isPaper={sheet.isPaper && mayChange}
                key={row.questionId}
                onPick={(choice) =>
                  change(
                    (why) =>
                      rereadSheetAction({
                        assignmentId,
                        choice,
                        enrollmentId,
                        questionId: row.questionId,
                        why,
                      }),
                    { onDone: onRead },
                  )
                }
                row={row}
              />
            ))}
          </ol>
        </section>
      ))}
    </>
  );
}

/** What one student answered, for whoever has their paper in hand. */
export function StudentTest({
  assignmentId,
  isFirst,
  mayChange,
  mayCountLate,
  onClose,
  student,
  students,
}: {
  assignmentId: string;
  isFirst: boolean;
  mayChange: boolean;
  mayCountLate: boolean;
  onClose: () => void;
  student: Student;
  students: readonly Student[];
}) {
  const { enrollmentId, name } = student;
  const { read, sheet } = useStudentTest({ assignmentId, enrollmentId });
  const [isSwapping, setIsSwapping] = useState(false);

  if (isSwapping) {
    return (
      <SwapSheet
        assignmentId={assignmentId}
        onClose={onClose}
        student={student}
        students={students}
      />
    );
  }

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{name.full}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-4 pt-2">
          {student.cameAfter && (
            <CameAfter
              assignmentId={assignmentId}
              enrollmentId={enrollmentId}
              mayCount={mayCountLate}
              onCounted={onClose}
            />
          )}
          {sheet ? (
            <SheetRows
              assignmentId={assignmentId}
              enrollmentId={enrollmentId}
              isFirst={isFirst}
              mayChange={mayChange}
              onRead={() => void read()}
              onSwap={() => setIsSwapping(true)}
              sheet={sheet}
              shortName={name.short}
            />
          ) : (
            <LinesSkeleton className="gap-5 py-2">
              <Skeleton className="h-9 w-28 rounded-md" />
            </LinesSkeleton>
          )}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
