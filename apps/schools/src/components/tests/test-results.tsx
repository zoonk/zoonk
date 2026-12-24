"use client";

import { SchoolLink } from "@/components/app/school-link";
import { showComingDay } from "@/lib/school-clock";
import { getAskTestPath, getCheckPath, getClassWorkPath, getScanPath } from "@/lib/school-paths";
import { getTeachAgainPath } from "@/lib/tests/teach-again";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ItemLine, ItemSupport } from "@zoonk/learn/questions/item-text";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { ClockPlusIcon, PrinterIcon, ScanLineIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";
import { findNeeds } from "./find-needs";
import { FirstResults } from "./first-results";
import { MoreTime } from "./more-time";
import { QuestionTally } from "./question-tally";
import { TestQuestions } from "./test-questions";
import { TestStudents } from "./test-students";

type Step = { href: string; icon?: React.ReactNode; name: string };

/** Until half the class's tests are in, reading them is what's next. After that it's for whoever comes late. */
function isPileUnread({ students }: Pick<TestPage, "students">): boolean {
  return students.filter(({ score }) => score).length < students.length / 2;
}

/** What's left to do with a test, first things first. A bar holds the first two. */
function useSteps({ assignmentId, test }: { assignmentId: string; test: TestPage }): Step[] {
  const t = useExtracted();
  const { classId, classSubjectId, isFirst, mayChange, skills, students, way } = test;
  const waiting = students.filter(({ score }) => score && score.waiting > 0).length;
  const isUnread = isPileUnread(test);
  const needs = isFirst ? null : findNeeds(skills);

  if (!mayChange) {
    return [];
  }

  return [
    ...(way === "paper" && isUnread
      ? [
          {
            href: getScanPath(assignmentId),
            icon: <ScanLineIcon aria-hidden="true" data-icon="inline-start" />,
            name: t({
              description: "[button] Reads a pile of paper tests with the phone's camera.",
              message: "Read the tests",
            }),
          },
        ]
      : []),
    ...(way === "cards" && isUnread
      ? [
          {
            href: getAskTestPath({ assignmentId, classId }),
            icon: <ScanLineIcon aria-hidden="true" data-icon="inline-start" />,
            name: t("Ask with cards"),
          },
        ]
      : []),
    ...(waiting > 0
      ? [
          {
            href: getCheckPath(assignmentId),
            name: t("{count, plural, one {Check #} other {Check #}}", { count: waiting }),
          },
        ]
      : []),
    ...(needs
      ? [
          {
            href: getTeachAgainPath({ classId, classSubjectId, ...needs }),
            name: t("Teach it again"),
          },
        ]
      : []),
  ].slice(0, 2);
}

function StepsBar({ steps: [main, second] }: { steps: Step[] }) {
  return (
    main && (
      <BottomBar>
        <BottomBarActions
          secondary={
            second && (
              <SchoolLink
                className={buttonVariants({ size: "xl", variant: "outline" })}
                href={second.href}
              >
                {second.icon}
                {second.name}
              </SchoolLink>
            )
          }
        >
          <EnterLink href={main.href} link={SchoolLink}>
            {main.icon}
            {main.name}
          </EnterLink>
        </BottomBarActions>
      </BottomBar>
    )
  );
}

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

function BySkill({ skills }: Pick<TestPage, "skills">) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    skills.length > 0 && (
      <PageSection className="gap-4">
        <PageSectionTitle>{t("By skill")}</PageSectionTitle>
        <ul className="flex flex-col gap-4">
          {skills.map(({ name, of, right, skillId }) => (
            <li
              className="grid grid-cols-[minmax(0,1fr)_2.75rem] items-center gap-x-4 gap-y-2 text-sm sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_2.75rem]"
              key={skillId}
            >
              <span className="leading-snug max-sm:col-span-2">{name}</span>
              <Meter>
                <MeterFill className="bg-success" share={of > 0 ? right / of : 0} />
              </Meter>
              <span className="text-muted-foreground text-end font-mono text-xs tabular-nums">
                {format.number(of > 0 ? right / of : 0, { style: "percent" })}
              </span>
            </li>
          ))}
        </ul>
      </PageSection>
    )
  );
}

/** What can be done with it at any time, away from what's next. */
function TestActions({
  assignmentId,
  isPrinting,
  onPrint,
  test,
}: {
  assignmentId: string;
  isPrinting: boolean;
  onPrint: () => void;
  test: TestPage;
}) {
  const t = useExtracted();
  const [isGivingTime, setIsGivingTime] = useState(false);
  const { mayChange, students, way } = test;

  if (!mayChange) {
    return null;
  }

  const isPaper = way === "paper";
  const isOpen = way === "screens" && students.some(({ state }) => state === "started");
  const isLate = isPaper && !isPileUnread(test) && students.some(({ score }) => !score);

  return (
    <>
      {isOpen && (
        <Button onClick={() => setIsGivingTime(true)} variant="ghost">
          <ClockPlusIcon aria-hidden="true" data-icon="inline-start" />
          {t("More time")}
        </Button>
      )}
      {isLate && (
        <SchoolLink
          className={buttonVariants({ variant: "ghost" })}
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
        <Button busy={isPrinting} onClick={onPrint} variant="ghost">
          <PrinterIcon aria-hidden="true" data-icon="inline-start" />
          {t("Print")}
        </Button>
      )}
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
export function TestResults({
  assignmentId,
  isPrinting,
  onPrint,
  test,
}: {
  assignmentId: string;
  isPrinting: boolean;
  onPrint: () => void;
  test: TestPage;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const format = useFormatter();
  const steps = useSteps({ assignmentId, test });

  const {
    classId,
    className,
    day,
    isFirst,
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
          isPrinting={isPrinting}
          onPrint={onPrint}
          test={test}
        />
      }
      back={{ href: getClassWorkPath(classId), label: className }}
      bar={steps.length > 0 && <StepsBar steps={steps} />}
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
          t("{count, plural, one {# question} other {# questions}}", { count: questions.length }),
          way === "screens" && minutes && t("{minutes, number} min", { minutes }),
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
          <BySkill skills={skills} />
          <TestQuestions assignmentId={assignmentId} mayChange={mayChange} questions={questions} />
        </>
      )}
      <TestStudents
        assignmentId={assignmentId}
        isFirst={isFirst}
        mayChange={mayChange}
        students={students}
      />
    </PlaceChildPage>
  );
}
