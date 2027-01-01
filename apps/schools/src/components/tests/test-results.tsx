"use client";

import { getClassWorkPath } from "@/lib/school-paths";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useExtracted, useFormatter } from "next-intl";
import { KindPicture } from "../look/picture";
import { ThingHead } from "../look/thing-head";
import { FirstResults } from "./first-results";
import { MostMissed, ResultDoors } from "./result-parts";
import { type ResultsProps, TestActions } from "./test-menu";
import { TestSteps, isInAlready } from "./test-steps";
import { TestStudents } from "./test-students";
import { useTestDays } from "./use-test-days";
import { useTestLength } from "./use-test-length";

/** The class's part of all the points, once somebody has some. */
function getShare({ students }: TestPage): { count: number; share: number } | null {
  const scores = students.flatMap(({ score }) => (score && score.of > 0 ? [score] : []));
  const of = scores.reduce((sum, score) => sum + score.of, 0);

  return of > 0
    ? { count: scores.length, share: scores.reduce((sum, score) => sum + score.got, 0) / of }
    : null;
}

const PICTURE = 96;

/** Its day, how long it is and its clock, until there's something to say of how it went. */
function useBefore() {
  const t = useExtracted();
  const showDays = useTestDays();
  const showLength = useTestLength();

  return ({ day, exam, lastDay, minutes, questions, today }: TestPage) =>
    [
      day &&
        (lastDay ?? day) >= today &&
        showDays({ day: lastDay ?? day, opensOn: lastDay && day, today }),
      showLength({ of: exam?.questions, questions: questions.length }),
      minutes && t("{minutes, number} min", { minutes }),
    ]
      .filter(Boolean)
      .join(" · ");
}

/** A given test: who's in until there's something to read, then one number, what to teach again and three doors. */
export function TestResults({ assignmentId, classes, isPrinting, onPrint, test }: ResultsProps) {
  const t = useExtracted();
  const format = useFormatter();
  const sayBefore = useBefore();
  const { classId, isFirst, mayChange, mayCountLate, students, way } = test;
  const share = getShare(test);
  const hasAnswers = share !== null;
  const isIn = students.filter((student) => isInAlready(student)).length;

  const tookIt = t({
    description: "How many of a class took a test, of everybody it's for.",
    message: "{count, number} of {of, number} took it",
    values: { count: share?.count ?? 0, of: students.length },
  });

  const inWords = t({
    description: "How many students did something, of everybody it's for.",
    message: "{count, number} of {of, number}",
    values: { count: isIn, of: students.length },
  });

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
      back={{
        href: getClassWorkPath(classId),
        label: t({
          description: "[class-work] Everything a class was given to do.",
          message: "Their work",
        }),
      }}
      bar={<TestSteps assignmentId={assignmentId} test={test} />}
      className="gap-7"
      header={
        <ThingHead
          art={
            isFirst ? (
              <LessonPicture picture={getSticker("seedling")} size={PICTURE} />
            ) : (
              <KindPicture kind="test" />
            )
          }
          line={
            hasAnswers ? (
              tookIt
            ) : (
              <span className="inline-block first-letter:uppercase">{sayBefore(test)}</span>
            )
          }
          readout={
            !(hasAnswers && isFirst) && (
              <BigQuantity>
                {share
                  ? format.number(share.share, { maximumFractionDigits: 0, style: "percent" })
                  : inWords}
              </BigQuantity>
            )
          }
          title={test.title}
        />
      }
    >
      {hasAnswers ? (
        <>
          {isFirst ? (
            <FirstResults test={test} />
          ) : (
            <MostMissed assignmentId={assignmentId} test={test} />
          )}
          <ResultDoors assignmentId={assignmentId} test={test} />
        </>
      ) : (
        <TestStudents
          assignmentId={assignmentId}
          isFirst={isFirst}
          mayChange={mayChange}
          mayCountLate={mayCountLate}
          students={students}
          way={way}
        />
      )}
    </PlaceChildPage>
  );
}
