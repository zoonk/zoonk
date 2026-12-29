"use client";

import { type PlayableSpokenAnswerStep } from "@zoonk/core/lesson-player/playable-lesson";
import { isWrittenInLatin } from "@zoonk/utils/languages";
import { keepSpacedMarks } from "@zoonk/utils/spaced-marks";
import { useExtracted } from "next-intl";
import { type SpokenAnswerHeard } from "../lesson-player-types";

/** What we heard, with its sound under it where the line has its own. Nothing the learner can't read. */
export function Transcript({
  heard: { transcript, transcriptRomanization },
  step,
}: {
  heard: SpokenAnswerHeard;
  step: PlayableSpokenAnswerStep;
}) {
  const t = useExtracted();
  const { language, romanization } = step.content;
  const needsSound = Boolean(romanization) && !isWrittenInLatin(transcript);

  if (!transcript || (needsSound && !transcriptRomanization)) {
    return null;
  }

  return (
    <div className="flex flex-col gap-1">
      <p className="text-muted-foreground text-sm font-medium">{t("What we heard")}</p>
      <p className="text-lg leading-relaxed" lang={language}>
        {keepSpacedMarks(transcript)}
      </p>
      {needsSound && <p className="text-muted-foreground text-sm">{transcriptRomanization}</p>}
    </div>
  );
}
