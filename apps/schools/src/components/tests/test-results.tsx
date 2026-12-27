"use client";

import { SchoolLink } from "@/components/app/school-link";
import { getClassWorkPath, getScanPath } from "@/lib/school-paths";
import { endTestAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type ClassForTest, type TestPage } from "@zoonk/core/schools/tests/get-test";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { ItemLine, ItemSupport } from "@zoonk/learn/questions/item-text";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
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
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";
import { BySkill } from "./by-skill";
import { FirstResults } from "./first-results";
import { GiveAgain } from "./give-again";
import { KeepOpen } from "./keep-open";
import { MoreTime } from "./more-time";
import { QuestionTally } from "./question-tally";
import { TestDay } from "./test-day";
import { TestQuestions } from "./test-questions";
import { TestSteps, isPileUnread } from "./test-steps";
import { TestStudents } from "./test-students";
import { useTestDays } from "./use-test-days";
import { useTestLength } from "./use-test-length";
import { useTestReasons } from "./use-test-reasons";

/** The class's part of all the points, once somebody has some. */
function getShare({ students }: TestPage): { count: number; share: number } | null {
  const scores = students.flatMap(({ score }) => (score && score.of > 0 ? [score] : []));
  const of = scores.reduce((sum, score) => sum + score.of, 0);

  return of > 0
    ? { count: scores.length, share: scores.reduce((sum, score) => sum + score.got, 0) / of }
    : null;
}

function MostMissed({ test: { missedId, questions } }: { test: TestPage }) {
  const t = useExtracted();
  const question = questions.find(({ id }) => id === missedId);

  return (
    question && (
      <PageSection>
        <PageSectionTitle>{t("Hardest question")}</PageSectionTitle>
        <div className="bg-muted/60 flex flex-col gap-6 rounded-2xl p-5 sm:p-7">
          <ItemSupport {...question.support} locale={question.language} />
          <p
            className="text-lg leading-snug font-medium text-pretty wrap-anywhere"
            lang={question.language}
          >
            <ItemLine locale={question.language} text={question.text} />
          </p>
          <QuestionTally question={question} />
        </div>
      </PageSection>
    )
  );
}

type ResultsProps = {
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
  const { change, pending } = useChange(useTestReasons());
  const [open, setOpen] = useState<"class" | "day" | "until" | null>(null);
  const close = () => setOpen(null);
  const { mayChange, shown, way } = test;
  const canMove = mayChange && way !== "screens" && isPileUnread(test);
  const canKeepOpen = mayChange && way === "screens" && test.day !== null && !shown;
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
          <DropdownMenuItem
            disabled={pending}
            onClick={() => change(() => endTestAction({ assignmentId }))}
          >
            <CircleStopIcon aria-hidden="true" />
            {t({
              description:
                "[button] Closes a test for the class, with what each student said so far.",
              message: "End the test",
            })}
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
function TestActions({ assignmentId, classes, isPrinting, onPrint, test }: ResultsProps) {
  const t = useExtracted();
  const [isGivingTime, setIsGivingTime] = useState(false);
  const { mayChange, students, way } = test;

  // It changes nothing here, so a test of a year that's over goes to a class of this one too.
  const menu = <GivenMenu assignmentId={assignmentId} classes={classes} test={test} />;

  if (!mayChange) {
    return menu;
  }

  const isPaper = way === "paper";
  const isOpen = way === "screens" && students.some(({ state }) => state === "started");
  const isLate = isPaper && !isPileUnread(test) && students.some(({ score }) => !score);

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
            message: "Read more",
          })}
        </SchoolLink>
      )}
      {isPaper && (
        <Button busy={isPrinting} onClick={onPrint} size="bar" variant="outline">
          <PrinterIcon aria-hidden="true" data-icon="inline-start" />
          {t("Print")}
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

/** A given test: what's left to read, what the class missed, and what to do about it. */
export function TestResults({ assignmentId, classes, isPrinting, onPrint, test }: ResultsProps) {
  const t = useExtracted();
  const showDays = useTestDays();
  const format = useFormatter();
  const showLength = useTestLength();

  const {
    classId,
    className,
    day,
    exam,
    isFirst,
    lastDay,
    lists,
    mayChange,
    minutes,
    questions,
    skills,
    students,
    today,
    way,
  } = test;

  const share = getShare(test);
  const hasAnswers = share !== null;

  return (
    <PlaceChildPage
      actions={
        <TestActions
          assignmentId={assignmentId}
          classes={classes}
          isPrinting={isPrinting}
          onPrint={onPrint}
          test={test}
        />
      }
      back={{ href: getClassWorkPath(classId), label: className }}
      bar={<TestSteps assignmentId={assignmentId} test={test} />}
      className="gap-10"
      readout={
        share &&
        !isFirst && (
          <div className="flex flex-col items-end">
            <BigQuantity>
              {format.number(share.share, { maximumFractionDigits: 0, style: "percent" })}
            </BigQuantity>
            <span className="text-muted-foreground text-sm">
              {t("{count, plural, one {# test} other {# tests}}", { count: share.count })}
            </span>
          </div>
        )
      }
      subtitle={
        !hasAnswers &&
        [
          day &&
            (lastDay ?? day) >= today &&
            showDays({ day: lastDay ?? day, opensOn: lastDay && day, today }),
          showLength({ of: exam?.questions, questions: questions.length }),
          minutes && t("{minutes, number} min", { minutes }),
        ]
          .filter(Boolean)
          .join(" · ")
      }
      title={test.title}
    >
      {hasAnswers && isFirst && <FirstResults test={test} />}
      {hasAnswers && !isFirst && (
        <>
          <MostMissed test={test} />
          <BySkill exam={exam} lists={lists} mayOpen={mayChange} skills={skills} />
          <TestQuestions
            assignmentId={assignmentId}
            mayChange={mayChange}
            questions={questions}
            round={test.round}
          />
        </>
      )}
      <TestStudents
        assignmentId={assignmentId}
        isFirst={isFirst}
        keepsResults={test.keepsResults}
        mayChange={mayChange}
        mayCountLate={test.mayCountLate}
        students={students}
        way={way}
      />
    </PlaceChildPage>
  );
}
