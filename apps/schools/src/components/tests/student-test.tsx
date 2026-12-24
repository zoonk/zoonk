"use client";

import {
  readStudentTestAction,
  rereadSheetAction,
  swapSheetsAction,
} from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { type StudentSheet } from "@zoonk/core/schools/tests/see-student-test";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Toggle } from "@zoonk/ui/components/toggle";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { ArrowLeftRightIcon, CheckIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { FormSheet } from "../app/form-sheet";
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

  const read = useCallback(async () => {
    const { data } = await safeAsync(() => readStudentTestAction({ assignmentId, enrollmentId }));
    setSheet((now) => data ?? now);
  }, [assignmentId, enrollmentId]);

  useEffect(() => {
    void read();
  }, [read]);

  return { read, sheet };
}

/** Whose sheet it really is: the answers of the two trade places. */
function SwapSheet({
  assignmentId,
  onClose,
  student,
  students,
}: {
  assignmentId: string;
  onClose: () => void;
  student: Student;
  students: readonly Student[];
}) {
  const t = useExtracted();
  const { change, pending } = useChange(useTestReasons());
  const [toId, setToId] = useState<string | null>(null);

  return (
    <FormSheet
      action={t({ description: "[button] Two students' answers trade places.", message: "Swap" })}
      busy={pending}
      canSave={toId !== null}
      onClose={onClose}
      onSubmit={() =>
        toId &&
        change(() => swapSheetsAction({ assignmentId, fromId: student.enrollmentId, toId }), {
          onDone: onClose,
        })
      }
      title={t("Who wrote on it?")}
    >
      <div aria-label={t("Students")} className="flex flex-wrap gap-2" role="group">
        {students
          .filter(({ enrollmentId }) => enrollmentId !== student.enrollmentId)
          .map(({ enrollmentId, name }) => (
            <Toggle
              key={enrollmentId}
              onPressedChange={() => setToId(enrollmentId)}
              pressed={enrollmentId === toId}
              size="lg"
              variant="outline"
            >
              {name.short}
            </Toggle>
          ))}
      </div>
    </FormSheet>
  );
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
      aria-label={t({ description: "An answer that isn't right.", message: "Missed" })}
      className="text-muted-foreground size-4"
      role="img"
    />
  );
}

/** One row of the sheet, in the letters of the paper beside it. On paper, a press says what it really shows. */
function AnswerRow({
  isPaper,
  number,
  onPick,
  row: { choice, choices, isRight, right, text },
}: {
  isPaper: boolean;
  number: number;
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

/** What one student answered, for whoever has their paper in hand. */
export function StudentTest({
  assignmentId,
  isFirst,
  mayChange,
  onClose,
  student,
  students,
}: {
  assignmentId: string;
  isFirst: boolean;
  mayChange: boolean;
  onClose: () => void;
  student: Student;
  students: readonly Student[];
}) {
  const t = useExtracted();
  const { enrollmentId, name } = student;
  const { read, sheet } = useStudentTest({ assignmentId, enrollmentId });
  const { change } = useChange(useTestReasons());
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
          {sheet ? (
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
                  <Button onClick={() => setIsSwapping(true)} variant="outline">
                    <ArrowLeftRightIcon aria-hidden="true" data-icon="inline-start" />
                    {t("Someone else’s sheet")}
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
              <ol className="divide-border/60 flex flex-col divide-y">
                {sheet.rows.map((row, index) => (
                  <AnswerRow
                    isPaper={sheet.isPaper && mayChange}
                    key={row.questionId}
                    number={index + 1}
                    onPick={(choice) =>
                      change(
                        () =>
                          rereadSheetAction({
                            assignmentId,
                            choice,
                            enrollmentId,
                            questionId: row.questionId,
                          }),
                        { onDone: () => void read() },
                      )
                    }
                    row={row}
                  />
                ))}
              </ol>
            </>
          ) : (
            <div aria-hidden="true" className="flex flex-col gap-5 py-2">
              <Skeleton className="h-9 w-28 rounded-md" />
              {["w-3/4", "w-2/3", "w-4/5"].map((width) => (
                <Skeleton className={`h-4 rounded-sm ${width}`} key={width} />
              ))}
            </div>
          )}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
