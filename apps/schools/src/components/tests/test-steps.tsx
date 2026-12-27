"use client";

import { SchoolLink } from "@/components/app/school-link";
import { getAskTestPath, getCheckPath, getScanPath } from "@/lib/school-paths";
import { getTeachAgainPath } from "@/lib/tests/teach-again";
import { endTestAction, shareTestAction, takeBackTestAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { ScanLineIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useShownNote } from "../marks/use-shown-note";
import { findNeeds } from "./find-needs";
import { useTestReasons } from "./use-test-reasons";

type Step = { icon?: React.ReactNode; name: string } & (
  | { busy: boolean; onClick: () => void }
  | { href: string }
);

/** Whoever may not read a score yet still sees who finished. */
function isIn({ score, state }: TestPage["students"][number]): boolean {
  return score !== null || state === "done" || state === "toCheck";
}

/** Until half the class's tests are in, reading them is what's next. After that it's for whoever comes late. */
export function isPileUnread({ students }: Pick<TestPage, "students">): boolean {
  return students.filter((student) => isIn(student)).length < students.length / 2;
}

/** What each student got goes to them at the school's calm hour, once there's nothing left to check. */
function useSharing({ assignmentId, test }: { assignmentId: string; test: TestPage }) {
  const t = useExtracted();
  const { change, pending: busy } = useChange(useTestReasons());
  const { mayShare, shown, students } = test;
  const isChecked = students.every(({ score }) => !score || score.waiting === 0);

  return {
    share:
      mayShare && !shown && !isPileUnread(test) && isChecked
        ? {
            busy,
            name: t({
              description: "Sends a class's results to students, then families.",
              message: "Share results",
            }),
            onClick: () => change(() => shareTestAction({ assignmentId })),
          }
        : null,
    takeBack:
      mayShare && shown && !shown.isOut
        ? {
            busy,
            name: t({
              description: "Stops results from coming out at the hour they were going to.",
              message: "Don’t share yet",
            }),
            onClick: () => change(() => takeBackTestAction({ assignmentId })),
          }
        : null,
  };
}

/** What's left to do with a test, first things first. A bar holds the first two. */
function useSteps({ assignmentId, test }: { assignmentId: string; test: TestPage }): Step[] {
  const t = useExtracted();
  const { classId, classSubjectId, isFirst, mayChange, skills, students, way } = test;
  const waiting = students.filter(({ score }) => score && score.waiting > 0).length;
  const isUnread = isPileUnread(test);
  const needs = isFirst ? null : findNeeds(skills);
  const { share, takeBack } = useSharing({ assignmentId, test });
  const { change, pending } = useChange(useTestReasons());

  if (!mayChange) {
    return [];
  }

  // Nobody is left to take it, so its results needn't wait for its last day.
  const isOverEarly =
    test.keepsResults && test.isOpen && students.every(({ state }) => state === "done");

  return [
    ...(isOverEarly
      ? [
          {
            busy: pending,
            name: t({
              description:
                "[button] Closes a test for the class, with what each student said so far.",
              message: "End the test",
            }),
            onClick: () => change(() => endTestAction({ assignmentId })),
          },
        ]
      : []),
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
    ...(share ? [share] : []),
    ...(needs
      ? [
          {
            href: getTeachAgainPath({ classId, classSubjectId, ...needs }),
            name: t("Teach it again"),
          },
        ]
      : []),
    ...(takeBack ? [takeBack] : []),
  ].slice(0, 2);
}

/** The first thing left goes with Enter, and the second waits beside it. */
function StepButton({ isMain, step }: { isMain: boolean; step: Step }) {
  const words = (
    <>
      {step.icon}
      {step.name}
    </>
  );

  if ("href" in step) {
    return isMain ? (
      <EnterLink href={step.href} link={SchoolLink}>
        {words}
      </EnterLink>
    ) : (
      <SchoolLink className={buttonVariants({ size: "xl", variant: "outline" })} href={step.href}>
        {words}
      </SchoolLink>
    );
  }

  return isMain ? (
    <EnterButton busy={step.busy} onClick={step.onClick}>
      {words}
    </EnterButton>
  ) : (
    <Button busy={step.busy} onClick={step.onClick} size="xl" variant="outline">
      {words}
    </Button>
  );
}

/** What's left to do with a test, or nothing. */
export function TestSteps({ assignmentId, test }: { assignmentId: string; test: TestPage }) {
  const [main, second] = useSteps({ assignmentId, test });
  const sayShown = useShownNote(test.timeZone);
  const { shown } = test;

  return (
    main && (
      <BottomBar note={shown && !shown.isOut && sayShown(shown)}>
        <BottomBarActions secondary={second && <StepButton isMain={false} step={second} />}>
          <StepButton isMain step={main} />
        </BottomBarActions>
      </BottomBar>
    )
  );
}
