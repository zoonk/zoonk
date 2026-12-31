"use client";

import { SchoolLink } from "@/components/app/school-link";
import { getScanPath } from "@/lib/check-paths";
import { getAskTestPath, getCheckPath } from "@/lib/school-paths";
import { shareTestAction, takeBackTestAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useShownNote } from "../marks/use-shown-note";
import { useEndTest } from "./use-end-test";
import { useTestReasons } from "./use-test-reasons";

type Step = { name: string } & ({ busy: boolean; onClick: () => void } | { href: string });

/** Whoever may not read a score yet still sees who finished. */
export function isInAlready({ score, state }: TestPage["students"][number]): boolean {
  return score !== null || state === "done" || state === "toCheck";
}

/** Until half the class's tests are in, reading them is what's next. After that it's for whoever comes late. */
export function isPileUnread({ students }: Pick<TestPage, "students">): boolean {
  return students.filter((student) => isInAlready(student)).length < students.length / 2;
}

/** What each student got goes to them at the school's calm hour, once there's nothing left to check. */
function useSharing({ assignmentId, test }: { assignmentId: string; test: TestPage }) {
  const t = useExtracted();
  const { change, pending: busy } = useChange(useTestReasons());
  const { className, mayShare, shown, students } = test;
  const isChecked = students.every(({ score }) => !score || score.waiting === 0);

  return {
    share:
      mayShare && !shown && !isPileUnread(test) && isChecked
        ? {
            busy,
            name: t({
              description:
                "[button] Sends a class what each of its students got. {name} is the class, such as 6A.",
              message: "Share with {name}",
              values: { name: className },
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

/** What's left to do with a test before it's over, first things first. */
function useStep({ assignmentId, test }: { assignmentId: string; test: TestPage }): Step | null {
  const t = useExtracted();
  const { classId, mayChange, students, way } = test;
  const waiting = students.filter(({ score }) => score && score.waiting > 0).length;
  const isUnread = isPileUnread(test);
  const { end, name, pending } = useEndTest(assignmentId);

  if (!mayChange) {
    return null;
  }

  // Nobody is left to take it, so its results needn't wait for its last day.
  if (test.keepsResults && test.isOpen && students.every(({ state }) => state === "done")) {
    return { busy: pending, name, onClick: end };
  }

  if (way === "paper" && isUnread) {
    return {
      href: getScanPath(assignmentId),
      name: t({
        description: "[button] Reads a pile of paper tests with the phone's camera.",
        message: "Read their papers",
      }),
    };
  }

  if (way === "cards" && isUnread) {
    return { href: getAskTestPath({ assignmentId, classId }), name: t("Ask with cards") };
  }

  return waiting > 0
    ? {
        href: getCheckPath(assignmentId),
        name: t("{count, plural, one {Check #} other {Check #}}", { count: waiting }),
      }
    : null;
}

/** Whether the page's black button is one of these, so another one on it stays plain. */
export function useHasStep(props: { assignmentId: string; test: TestPage }): boolean {
  return useStep(props) !== null;
}

/** What's left to do, and what sends results, which is never the black button. Nothing when there's neither. */
export function TestSteps({ assignmentId, test }: { assignmentId: string; test: TestPage }) {
  const t = useExtracted();
  const step = useStep({ assignmentId, test });
  const { share, takeBack } = useSharing({ assignmentId, test });
  const sayShown = useShownNote(test.timeZone);
  const { shown } = test;
  const sharing = share ?? takeBack;

  if (!step && !sharing) {
    return null;
  }

  return (
    <BottomBar
      note={
        (shown && !shown.isOut && sayShown(shown)) ||
        (share &&
          t({
            description: "Over the button that shares a test's results: who hears first.",
            message: "Students see it first, then their families.",
          }))
      }
    >
      <BottomBarActions>
        {sharing && (
          <Button busy={sharing.busy} onClick={sharing.onClick} size="xl" variant="outline">
            {sharing.name}
          </Button>
        )}
        {step &&
          ("href" in step ? (
            <EnterLink href={step.href} link={SchoolLink}>
              {step.name}
            </EnterLink>
          ) : (
            <EnterButton busy={step.busy} onClick={step.onClick}>
              {step.name}
            </EnterButton>
          ))}
      </BottomBarActions>
    </BottomBar>
  );
}
