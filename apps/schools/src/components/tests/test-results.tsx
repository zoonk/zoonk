"use client";

import { SchoolLink } from "@/components/app/school-link";
import { showComingDay } from "@/lib/school-clock";
import { getClassWorkPath, getScanPath } from "@/lib/school-paths";
import { type ClassForTest, type TestPage } from "@zoonk/core/schools/tests/get-test";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ItemLine, ItemSupport } from "@zoonk/learn/questions/item-text";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { CalendarDaysIcon, ClockPlusIcon, CopyIcon, PrinterIcon, ScanLineIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";
import { BySkill } from "./by-skill";
import { FirstResults } from "./first-results";
import { GiveAgain } from "./give-again";
import { MoreTime } from "./more-time";
import { QuestionTally } from "./question-tally";
import { TestDay } from "./test-day";
import { TestQuestions } from "./test-questions";
import { TestSteps, isPileUnread } from "./test-steps";
import { TestStudents } from "./test-students";
import { useTestLength } from "./use-test-length";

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

/** Another day while nobody took it yet, and another class for whoever gave it. */
function GivenMenu({
  assignmentId,
  classes,
  test,
}: Pick<ResultsProps, "assignmentId" | "classes" | "test">) {
  const t = useExtracted();
  const [open, setOpen] = useState<"class" | "day" | null>(null);
  const close = () => setOpen(null);
  const canMove = test.mayChange && test.way !== "screens" && isPileUnread(test);

  if (!canMove && classes.length === 0) {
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
        {classes.length > 0 && (
          <DropdownMenuItem onClick={() => setOpen("class")}>
            <CopyIcon aria-hidden="true" />
            {t("Give to another class")}
          </DropdownMenuItem>
        )}
      </TaskHeaderMenu>
      {open === "day" && <TestDay assignmentId={assignmentId} onClose={close} test={test} />}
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
  const locale = useAppLocale();
  const format = useFormatter();
  const showLength = useTestLength();

  const {
    classId,
    className,
    day,
    exam,
    isFirst,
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
          day && day >= today && showComingDay({ day, locale, today }),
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
          <TestQuestions assignmentId={assignmentId} mayChange={mayChange} questions={questions} />
        </>
      )}
      <TestStudents
        assignmentId={assignmentId}
        isFirst={isFirst}
        mayChange={mayChange}
        mayCountLate={test.mayCountLate}
        students={students}
        way={way}
      />
    </PlaceChildPage>
  );
}
