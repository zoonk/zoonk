"use client";

import { AudioLinesIcon, MicIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { StepCard, StepDetail, StepHeader, StepTitle } from "../../_components/step-card";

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

export function PronunciationReviewEmpty() {
  const t = useExtracted();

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
