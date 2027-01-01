"use client";

import { askForLessonsAction } from "@/lib/dashboard/draft-ask-actions";
import { BRAND_PRICES } from "@zoonk/brand-prices/amounts";
import { useEstimatedPrice } from "@zoonk/brand-prices/price-lines";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { useDraftingProblem } from "../lessons/drafted/drafting-problem";

/** Has our AI write the lessons that wait for it, under the price of all of them. */
export function WriteLessonsBar({
  courseId,
  isTranslation,
  lessonIds,
}: {
  courseId: string;
  /** They're written already in the page's main language. */
  isTranslation: boolean;
  lessonIds: readonly string[];
}) {
  const t = useExtracted();
  const estimate = useEstimatedPrice(useAppLocale());
  const toProblem = useDraftingProblem();
  const [starting, start] = useTransition();
  const cents = isTranslation ? BRAND_PRICES.draftInLanguageAi : BRAND_PRICES.draftFromMaterialAi;
  const values = { count: lessonIds.length, price: estimate(lessonIds.length * cents) };

  function write() {
    start(async () => {
      const { data } = await safeAsync(() => askForLessonsAction({ courseId, lessonIds }));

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
