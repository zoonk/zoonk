"use client";

import { type PronunciationReviewsView } from "@zoonk/core/language/pronunciation/pronunciation-contract";
import { DateLeaf } from "@zoonk/ui/components/date-leaf";
import { AudioLinesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { StepCard, StepDetail, StepHeader, StepTitle } from "../../_components/step-card";
import { useAppLocale } from "../../_utils/locale";

type NextDay = NonNullable<PronunciationReviewsView["nextDay"]>;

/** Words are scheduled: the day they come back is the screen's one thing. */
function NextWords({ nextDay }: { nextDay: NextDay }) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <StepCard role="status">
      <DateLeaf isoDate={nextDay.day} locale={locale} size="page" />

      <StepHeader>
        <StepTitle>
          {t({
            description:
              "Under the date the words the learner found hard to say come back to the Say it again practice: how many come back that day.",
            message: "{count, plural, one {# hard word comes back} other {# hard words come back}}",
            values: { count: nextDay.count },
          })}
        </StepTitle>
        <StepDetail>{t("Nothing to say again today.")}</StepDetail>
      </StepHeader>
    </StepCard>
  );
}

export function PronunciationReviewEmpty({ nextDay }: { nextDay: NextDay | null }) {
  const t = useExtracted();

  if (nextDay) {
    return <NextWords nextDay={nextDay} />;
  }

  return (
    <StepCard role="status">
      <span className="bg-success/10 text-success flex size-20 items-center justify-center rounded-full">
        <AudioLinesIcon aria-hidden="true" className="size-8" />
      </span>

      <StepHeader>
        <StepTitle>{t("No words to say again today")}</StepTitle>
        <StepDetail>{t("Words that were hard to say come back here.")}</StepDetail>
      </StepHeader>
    </StepCard>
  );
}
