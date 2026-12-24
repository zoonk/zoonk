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
      neverLeaves: t("They stay even when nobody tries. Say what makes it worse."),
      saysLimit: t("They gave their limit away. Take the number out of what they want."),
      tooEasy: t("Somebody rude or careless still wins. Make the limit stricter."),
      tooHard: t("Somebody good can’t win. Check that what your people can offer fits the limit."),
    })[problem];
}

/** A page plays itself against somebody good, careless and rude before people get it. */
export function SituationTest({
  company,
  isTested,
  situationId,
  test,
}: {
  company: string;
  isTested: boolean;
  situationId: string;
  test: Test | null;
}) {
  const t = useExtracted();
  const router = useRouter();
  const ask = usePracticeAction();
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
      <h2 className="text-sm font-semibold">{t("Not given yet")}</h2>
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
            {t("Test it")}
          </Button>
        </>
      )}
    </section>
  );
}
