"use client";

import { SchoolLink } from "@/components/app/school-link";
import { getScanPath } from "@/lib/check-paths";
import { type ClassForTest, type TestPage } from "@zoonk/core/schools/tests/get-test";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import {
  CalendarDaysIcon,
  CircleStopIcon,
  ClockPlusIcon,
  CopyIcon,
  PrinterIcon,
  ScanLineIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { GiveAgain } from "./give-again";
import { KeepOpen } from "./keep-open";
import { MoreTime } from "./more-time";
import { TestDay } from "./test-day";
import { isInAlready, isPileUnread } from "./test-steps";
import { useEndTest } from "./use-end-test";

export type ResultsProps = {
  assignmentId: string;
  /** Their other classes that could have it too. */
  classes: readonly ClassForTest[];
  isPrinting: boolean;
  onPrint: () => void;
  test: TestPage;
};

/**
 * Another day while nobody took it yet, on screens a later one to close or the end of it now, and another class
 * for whoever gave it.
 */
function GivenMenu({
  assignmentId,
  classes,
  test,
}: Pick<ResultsProps, "assignmentId" | "classes" | "test">) {
  const t = useExtracted();
  const { end, name, pending } = useEndTest(assignmentId);
  const [open, setOpen] = useState<"class" | "day" | "until" | null>(null);
  const close = () => setOpen(null);
  const { mayChange, mayKeepOpen, way } = test;
  const canMove = mayChange && way !== "screens" && isPileUnread(test);
  const canKeepOpen = mayChange && mayKeepOpen;
  const canEnd = mayChange && test.isOpen;

  if (!canMove && !canKeepOpen && !canEnd && classes.length === 0) {
    return null;
  }

  return (
    <>
      <TaskHeaderMenu>
        {canMove && (
          <DropdownMenuItem onClick={() => setOpen("day")}>
            <CalendarDaysIcon aria-hidden="true" />
            {t("Another day")}
          </DropdownMenuItem>
        )}
        {canKeepOpen && (
          <DropdownMenuItem onClick={() => setOpen("until")}>
            <CalendarDaysIcon aria-hidden="true" />
            {t("Keep it open")}
          </DropdownMenuItem>
        )}
        {canEnd && (
          <DropdownMenuItem disabled={pending} onClick={end}>
            <CircleStopIcon aria-hidden="true" />
            {name}
          </DropdownMenuItem>
        )}
        {classes.length > 0 && (
          <DropdownMenuItem onClick={() => setOpen("class")}>
            <CopyIcon aria-hidden="true" />
            {t("Give to another class")}
          </DropdownMenuItem>
        )}
      </TaskHeaderMenu>
      {open === "day" && <TestDay assignmentId={assignmentId} onClose={close} test={test} />}
      {open === "until" && <KeepOpen assignmentId={assignmentId} onClose={close} test={test} />}
      {open === "class" && (
        <GiveAgain assignmentId={assignmentId} classes={classes} onClose={close} />
      )}
    </>
  );
}

/** What can be done with it at any time, away from what's next. */
export function TestActions({ assignmentId, classes, isPrinting, onPrint, test }: ResultsProps) {
  const t = useExtracted();
  const [isGivingTime, setIsGivingTime] = useState(false);
  const { mayChange, students, way } = test;

  // It changes nothing here, so a test of a year that's over goes to a class of this one too.
  const menu = <GivenMenu assignmentId={assignmentId} classes={classes} test={test} />;

  if (!mayChange) {
    return menu;
  }

  const isPaper = way === "paper";
  const isOpen = test.mayGiveTime && students.some(({ state }) => state === "started");

  const isLate =
    isPaper && !isPileUnread(test) && students.some((student) => !isInAlready(student));

  return (
    <>
      {isOpen && (
        <Button onClick={() => setIsGivingTime(true)} size="bar" variant="outline">
          <ClockPlusIcon aria-hidden="true" data-icon="inline-start" />
          {t("More time")}
        </Button>
      )}
      {isLate && (
        <SchoolLink
          className={buttonVariants({ size: "bar", variant: "outline" })}
          href={getScanPath(assignmentId)}
        >
          <ScanLineIcon aria-hidden="true" data-icon="inline-start" />
          {t({
            description: "[button] Reads tests that came in later with the phone's camera.",
            message: "Scan more",
          })}
        </SchoolLink>
      )}
      {isPaper && (
        <Button busy={isPrinting} onClick={onPrint} size="bar" variant="outline">
          <PrinterIcon aria-hidden="true" data-icon="inline-start" />
          {/* Beside another button, its words would push out the way back on a phone. */}
          <span className={isLate ? "max-sm:sr-only" : undefined}>{t("Print")}</span>
        </Button>
      )}
      {menu}
      {isGivingTime && (
        <MoreTime
          assignmentId={assignmentId}
          onClose={() => setIsGivingTime(false)}
          students={students}
        />
      )}
    </>
  );
}
