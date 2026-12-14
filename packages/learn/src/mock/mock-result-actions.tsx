"use client";

import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { LearnLink } from "../learn-link";
import { TaskMainLink } from "../shell/task-frame";
import { useMockScreen } from "./mock-context";
import { getPracticedMock } from "./practiced-mock";

function usePracticedMock(): string | null {
  return getPracticedMock(useMockScreen().runner.view);
}

export function MockResultActions({ skip = false }: { skip?: boolean }) {
  const t = useExtracted();
  const { hrefs } = useMockScreen();
  const mockId = usePracticedMock();

  const practice = t({
    description: "Opens practice on the mistakes that are ready to fix.",
    id: "practiceMistakesAction",
    message: "Practice mistakes",
  });

  if (skip) {
    const outline = buttonVariants({ size: "xl", variant: "outline" });

    return (
      <>
        <LearnLink className={outline} href={hrefs.continue}>
          {t("Skip")}
        </LearnLink>
        {mockId && (
          <LearnLink className={outline} href={hrefs.mistakes(mockId)}>
            {practice}
          </LearnLink>
        )}
      </>
    );
  }

  return mockId ? (
    <TaskMainLink href={hrefs.mistakes(mockId)}>{practice}</TaskMainLink>
  ) : (
    <TaskMainLink href={hrefs.continue}>{t("Continue")}</TaskMainLink>
  );
}

/**
 * The way on without reviewing, named as every result's way on is: the bar's second action,
 * outlined beside the main one. On a phone it takes the line above, since a translated pair
 * doesn't fit one row with the way back.
 */
export function MockResultContinue() {
  const t = useExtracted();
  const { hrefs } = useMockScreen();

  if (!usePracticedMock()) {
    return null;
  }

  return (
    <LearnLink className={buttonVariants({ size: "xl", variant: "outline" })} href={hrefs.continue}>
      {t("Continue")}
    </LearnLink>
  );
}
