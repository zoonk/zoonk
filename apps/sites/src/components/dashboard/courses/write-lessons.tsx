"use client";

import { askForLessonsAction } from "@/lib/dashboard/draft-ask-actions";
import { BRAND_PRICES } from "@zoonk/brand-prices/amounts";
import { useEstimatedPrice } from "@zoonk/brand-prices/price-lines";
import { type CourseWriting } from "@zoonk/core/brands/draft-asks/get-course-writing";
import { DraftAskProblem } from "@zoonk/db/enums";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { usePoll } from "@zoonk/learn/_utils/use-poll";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { useDraftingProblem } from "../lessons/drafted/drafting-problem";

const LOOK_MS = 4000;

const isWritingProblem = (code: string): code is DraftAskProblem =>
  Object.hasOwn(DraftAskProblem, code);

/**
 * Has our AI write the lessons of a course that wait for it, with the price of all of them, and says
 * why it couldn't write one. While some are written, the screen is drawn again as each one is done.
 */
export function WriteLessons({ courseId, lessons }: { courseId: string; lessons: CourseWriting }) {
  const t = useExtracted();
  const router = useRouter();
  const estimate = useEstimatedPrice(useAppLocale());
  const toProblem = useDraftingProblem();
  const [starting, start] = useTransition();
  const waiting = lessons.filter(({ state }) => state.status === "unwritten");

  usePoll({
    active: lessons.some(({ state }) => state.status === "writing"),
    intervalMs: LOOK_MS,
    onPoll: () => router.refresh(),
    startNow: false,
  });

  const notes = lessons.flatMap(({ gone, id, state: { problem, status }, title }) => {
    if (gone.length > 0) {
      const line = t({
        description:
          "Under a live lesson's name: the company changed the page it was written from. {named} is what the lesson shows that isn't there anymore, such as a command.",
        message: "Your page doesn’t say this anymore: {named}",
        values: { named: gone.join(", ") },
      });

      return [{ id, line, title }];
    }

    return status === "unwritten" && problem && isWritingProblem(problem.code)
      ? [
          {
            id,
            line: toProblem({ from: "material", problem: problem.code, said: problem.said }),
            title,
          },
        ]
      : [];
  });

  function write() {
    start(async () => {
      const { data } = await safeAsync(() =>
        askForLessonsAction({ courseId, lessonIds: waiting.map(({ id }) => id) }),
      );

      if (data?.status !== "asked") {
        showErrorToast(toProblem({ from: "material", problem: "broke" }));
      } else if (data.stopped) {
        showErrorToast(toProblem({ from: "material", problem: data.stopped }));
      }
    });
  }

  return (
    <>
      {notes.length > 0 && (
        <ul className="flex flex-col gap-3 text-sm">
          {notes.map(({ id, line, title }) => (
            <li key={id}>
              <strong className="font-medium">{title}</strong>
              <p className="text-muted-foreground">{line}</p>
            </li>
          ))}
        </ul>
      )}
      {waiting.length > 0 && (
        <BottomBar>
          <BottomBarActions>
            <EnterButton busy={starting} onClick={write}>
              {t({
                description:
                  "On a course whose lessons were suggested: has our AI write them. {count} is how many wait, and {price} is an estimate for all of them, such as “About $2.00”.",
                message: "{count, plural, one {Write # lesson} other {Write # lessons}} · {price}",
                values: {
                  count: waiting.length,
                  price: estimate(waiting.length * BRAND_PRICES.draftFromMaterialAi),
                },
              })}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      )}
    </>
  );
}
