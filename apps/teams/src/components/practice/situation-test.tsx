"use client";

import { type seeSituationPage } from "@zoonk/core/practice/situations";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { type z } from "zod";
import { testSituationAction } from "./situation-actions";
import { usePracticeAction } from "./use-practice-action";

type Test = NonNullable<z.output<typeof seeSituationPage.output>["test"]>;

const CHECK_EVERY_MS = 5000;

function useProblemText() {
  const t = useExtracted();

  return (problem: Test["problems"][number]): string =>
    ({
      neverLeaves: t({
        description:
          "What to fix in a conversation to practice, after a test of it: the other person never leaves, however badly they're treated.",
        message: "They stay even when nobody tries. Say what makes it worse.",
      }),
      saysLimit: t({
        description:
          "What to fix in a conversation to practice, after a test of it: the other person said the least they accept.",
        message: "They gave their limit away. Take the number out of what they want.",
      }),
      tooEasy: t({
        description:
          "What to fix in a conversation to practice, after a test of it: it's too easy.",
        message: "Somebody rude or careless still wins. Make the limit stricter.",
      }),
      tooHard: t({
        description:
          "What to fix in a conversation to practice, after a test of it: it's too hard.",
        message: "Somebody good can’t win. Check that what your people can offer fits the limit.",
      }),
    })[problem];
}

/** A page plays itself against somebody good, careless and rude before people get it. */
export function SituationTest({
  company,
  isTested,
  onDrop,
  situationId,
  test,
}: {
  company: string;
  isTested: boolean;
  /** Only while people have the page from before: goes back to it. False when it couldn't. */
  onDrop?: () => Promise<boolean>;
  situationId: string;
  test: Test | null;
}) {
  const t = useExtracted();
  const router = useRouter();
  const ask = usePracticeAction();
  const drop = usePracticeAction();
  const describe = useProblemText();
  const [isAsked, setIsAsked] = useState(false);
  const isOver = isTested || test !== null;
  const isWaiting = isAsked && !isOver;

  // It ended, so a page changed after it can be tested again.
  if (isAsked && isOver) {
    setIsAsked(false);
  }

  useEffect(() => {
    if (!isWaiting) {
      return;
    }

    const timer = setInterval(() => router.refresh(), CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [isWaiting, router]);

  if (isTested) {
    return null;
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold">
        {onDrop ? t("People don’t have your changes yet") : t("Not given yet")}
      </h2>
      {onDrop && (
        <p className="text-muted-foreground text-sm">
          {t("They practice the page from before until this one passes its test.")}
        </p>
      )}
      {test ? (
        <ul className="flex flex-col gap-2 text-sm">
          {test.problems.map((problem) => (
            <li key={problem}>{describe(problem)}</li>
          ))}
        </ul>
      ) : (
        <>
          <p className="text-muted-foreground text-sm">
            {t(
              "It plays itself 8 times first, against somebody good, somebody careless and somebody rude, and 20 when it’s close. It costs what those chats do.",
            )}
          </p>
          <Button
            busy={ask.isBusy || isWaiting}
            className="self-start"
            onClick={() =>
              ask.run(async () => {
                const failed = await testSituationAction({ company, situationId });
                setIsAsked(failed === null);
                return failed;
              })
            }
          >
            {t({
              description:
                "A button. Has an AI play both sides of a conversation to practice, to see if it's fair.",
              message: "Test it",
            })}
          </Button>
        </>
      )}
      {onDrop && (
        <Button
          busy={drop.isBusy}
          className="self-start"
          onClick={() => drop.run(async () => ((await onDrop()) ? null : { isFailed: true }))}
          variant="outline"
        >
          {t({
            description:
              "A button. Undoes what somebody changed on a page, back to the one people have.",
            message: "Undo the changes",
          })}
        </Button>
      )}
    </section>
  );
}
