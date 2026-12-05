"use client";

import { type PronunciationReviewsView } from "@zoonk/core/language/pronunciation/pronunciation-contract";
import { DateLeaf } from "@zoonk/ui/components/date-leaf";
import { AudioLinesIcon, MicIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { StepCard, StepDetail, StepHeader, StepTitle } from "../../_components/step-card";
import { useAppLocale } from "../../_utils/locale";

/** Where a hard word would wait: its sound, its line and its mic, drawn empty. */
function GhostWord() {
  return (
    <li className="border-input flex h-14 items-center gap-4 rounded-2xl border border-dashed px-5">
      <AudioLinesIcon className="text-faint/70 size-5 shrink-0" />
      <span className="bg-surface-3 h-2 w-2/5 rounded-full" />
      <MicIcon className="text-faint/70 ms-auto size-5 shrink-0" />
    </li>
  );
}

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
        <MicIcon aria-hidden="true" className="size-8" />
      </span>

      <StepHeader>
        <StepTitle>{t("No words to say again today")}</StepTitle>
        <StepDetail>{t("Words that were hard to say come back here.")}</StepDetail>
      </StepHeader>

      <ul aria-hidden="true" className="flex w-full flex-col gap-3">
        <GhostWord />
        <GhostWord />
        <GhostWord />
      </ul>
    </StepCard>
  );
}
