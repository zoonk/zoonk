"use client";

import { type PronunciationAnswerGrade } from "@zoonk/core/language/pronunciation/pronunciation-contract";
import { BottomBarBand } from "@zoonk/ui/components/bottom-bar-band";
import { useExtracted } from "next-intl";
import { AnswerDiffFix, AnswerDiffStruck } from "../../_components/answer-diff-parts";
import {
  VerdictBar,
  VerdictBarAnswer,
  VerdictBarHeader,
  VerdictBarVerdict,
} from "../../_components/verdict-bar";
import { VerdictBarEnd } from "../../_components/verdict-bar-end";
import {
  type SpokenDispute,
  SpokenDisputeAction,
  SpokenDisputedLines,
  type SpokenTakeRequests,
  isDisputed,
} from "../../speech/spoken-dispute";

function getTone({
  dispute,
  grade,
}: {
  dispute: SpokenDispute | null;
  grade: PronunciationAnswerGrade;
}) {
  if (isDisputed(dispute)) {
    return "neutral";
  }

  return grade.isCorrect ? "right" : "wrong";
}

/**
 * A take's verdict, placed in the bar as a lesson's is. On a miss its one line is what we heard,
 * struck, beside the word, or the word alone when we didn't hear it; a take the learner disputed
 * shows only that it doesn't count.
 */
export function PronunciationVerdict({
  graded,
  onDispute,
  spokenTakes,
  word,
}: {
  graded: { dispute: SpokenDispute | null; grade: PronunciationAnswerGrade } | null;
  onDispute: () => void;
  spokenTakes: SpokenTakeRequests | undefined;
  word: string;
}) {
  const t = useExtracted();

  if (!graded) {
    return null;
  }

  const { dispute, grade } = graded;
  const tone = getTone(graded);
  const miss = grade.pieces.find((piece) => piece.status && piece.status !== "correct");

  if (isDisputed(dispute)) {
    return (
      <BottomBarBand arrives tone={tone}>
        <VerdictBar aria-label={t("Answer feedback")} tone={tone}>
          <SpokenDisputedLines dispute={dispute} sendRecording={spokenTakes?.sendRecording} />
        </VerdictBar>
      </BottomBarBand>
    );
  }

  return (
    <BottomBarBand arrives tone={tone}>
      <VerdictBar aria-label={t("Answer feedback")} tone={tone}>
        <VerdictBarHeader>
          <VerdictBarVerdict verdict={grade.isCorrect ? "correct" : "incorrect"} />
          <VerdictBarEnd>
            {spokenTakes && <SpokenDisputeAction dispute={dispute} onDispute={onDispute} />}
          </VerdictBarEnd>
        </VerdictBarHeader>

        {miss?.heard && (
          <>
            <VerdictBarAnswer>
              <AnswerDiffStruck>{miss.heard}</AnswerDiffStruck>{" "}
              <AnswerDiffFix>{word}</AnswerDiffFix>
            </VerdictBarAnswer>
            <p className="sr-only">{t("We heard “{heard}”", { heard: miss.heard })}</p>
          </>
        )}

        {miss && !miss.heard && <VerdictBarAnswer missing>{word}</VerdictBarAnswer>}
      </VerdictBar>
    </BottomBarBand>
  );
}
