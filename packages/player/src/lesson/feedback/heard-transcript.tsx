"use client";

import { type PlayableSpokenAnswerStep } from "@zoonk/core/lesson-player/playable-lesson";
import { AnswerDiffParts } from "@zoonk/learn/_components/answer-diff-parts";
import { TaughtText } from "@zoonk/learn/language/taught-text";
import { isWrittenInLatin } from "@zoonk/utils/languages";
import { keepSpacedMarks } from "@zoonk/utils/spaced-marks";
import { useExtracted } from "next-intl";
import { diffAnswer } from "../_utils/answer-diff";
import { type SpokenAnswerHeard } from "../lesson-player-types";

/**
 * What we heard, with its sound under it where the line has its own. Nothing the learner can't read.
 * A `missed` line with all its words has nothing marked in it, so what came beside them is marked here.
 */
export function Transcript({
  heard: { transcript, transcriptRomanization, words },
  missed = false,
  step,
}: {
  heard: SpokenAnswerHeard;
  missed?: boolean;
  step: PlayableSpokenAnswerStep;
}) {
  const t = useExtracted();
  const { language, romanization, targetText } = step.content;
  const needsSound = Boolean(romanization) && !isWrittenInLatin(transcript);

  if (!transcript || (needsSound && !transcriptRomanization)) {
    return null;
  }

  const saidThemAll = missed && words.every((word) => word.status === "correct");
  const changes = saidThemAll ? diffAnswer({ answer: transcript, correct: targetText }) : null;

  return (
    <div className="flex flex-col gap-1">
      <p className="text-muted-foreground text-sm font-medium">{t("What we heard")}</p>
      <p className="text-lg leading-relaxed">
        <TaughtText language={language}>
          {changes ? <AnswerDiffParts parts={changes} /> : keepSpacedMarks(transcript)}
        </TaughtText>
      </p>
      {needsSound && <p className="text-muted-foreground text-sm">{transcriptRomanization}</p>}
    </div>
  );
}
