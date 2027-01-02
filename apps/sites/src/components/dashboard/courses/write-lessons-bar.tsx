"use client";

import { askForLessonsAction } from "@/lib/dashboard/draft-ask-actions";
import { BRAND_PRICES } from "@zoonk/company-prices/brand-amounts";
import { useEstimatedPrice } from "@zoonk/company-prices/estimated-price";
import { type OutlineLesson } from "@zoonk/core/brands/courses/get-brand-course";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { useDraftingProblem } from "../lessons/drafted/drafting-problem";

/** A video is looked at as well as read. */
const getCents = ({ hasVideo }: Pick<OutlineLesson, "hasVideo">): number =>
  hasVideo ? BRAND_PRICES.draftFromRecordingAi : BRAND_PRICES.draftFromMaterialAi;

/** Has our AI write the lessons that wait for it, under the price of all of them. */
export function WriteLessonsBar({
  courseId,
  isTranslation,
  lessons,
}: {
  courseId: string;
  /** They're written already in the page's main language. */
  isTranslation: boolean;
  lessons: readonly Pick<OutlineLesson, "hasVideo" | "id">[];
}) {
  const t = useExtracted();
  const estimate = useEstimatedPrice(useAppLocale());
  const toProblem = useDraftingProblem();
  const [starting, start] = useTransition();

  const cents = lessons.reduce(
    (sum, lesson) => sum + (isTranslation ? BRAND_PRICES.draftInLanguageAi : getCents(lesson)),
    0,
  );

  const values = { count: lessons.length, price: estimate(cents) };

  function write() {
    start(async () => {
      const { data } = await safeAsync(() =>
        askForLessonsAction({ courseId, lessonIds: lessons.map(({ id }) => id) }),
      );

      if (data?.status !== "asked") {
        showErrorToast(toProblem({ from: "material", problem: "broke" }));
      } else if (data.stopped) {
        showErrorToast(toProblem({ from: "material", problem: data.stopped }));
      }
    });
  }

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterButton busy={starting} onClick={write}>
          {isTranslation
            ? t({
                description:
                  "On a course in another language: has our AI translate its lessons. {count} is how many wait, and {price} is an estimate for all of them, such as “About $0.20”.",
                message:
                  "{count, plural, one {Translate # lesson} other {Translate # lessons}} · {price}",
                values,
              })
            : t({
                description:
                  "On a course whose lessons were suggested: has our AI write them. {count} is how many wait, and {price} is an estimate for all of them, such as “About $2.00”.",
                message: "{count, plural, one {Write # lesson} other {Write # lessons}} · {price}",
                values,
              })}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}
