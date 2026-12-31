"use client";

import { type SpeakingMockExam } from "@zoonk/core/language/conversations/conversation-contract";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { KindDot } from "../../_components/kind-tile";
import { LearnLink } from "../../learn-link";
import { CallsPaused } from "../conversation/calls-paused";
import { useSpeakingMockTitle } from "../conversation/conversation-labels";

export function useSpeakingMockDescription() {
  const t = useExtracted();

  const descriptions: Record<SpeakingMockExam, string> = {
    ielts: t(
      "A short speaking test with an examiner. After it, an estimated band for each criterion.",
    ),
    toefl: t(
      "Repeat sentences, then a short interview with an examiner. After it, an estimated band from 1 to 6 for each criterion.",
    ),
  };

  return (exam: SpeakingMockExam) => descriptions[exam];
}

export function SpeakingMockCard({
  exam,
  href,
  paused,
  showPause = true,
}: {
  exam: SpeakingMockExam;
  href: string;
  paused: boolean;
  showPause?: boolean;
}) {
  const t = useExtracted();
  const title = useSpeakingMockTitle();
  const description = useSpeakingMockDescription();

  return (
    <section aria-labelledby="language-speaking-mock" className="flex flex-col gap-3">
      <div className="flex items-baseline gap-3">
        <KindDot className="-translate-y-px" kind="conversation" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-reading font-medium" id="language-speaking-mock">
            {title(exam)}
          </h2>
          <p className="text-muted-foreground text-compact">{description(exam)}</p>
        </div>
      </div>

      {paused && showPause && <CallsPaused />}

      {!paused && (
        <LearnLink
          className={buttonVariants({ className: "self-start", size: "lg", variant: "outline" })}
          href={href}
        >
          <PlayIcon aria-hidden="true" />
          {t({ description: "[open-action] Opens what the row or card shows.", message: "Open" })}
        </LearnLink>
      )}
    </section>
  );
}
