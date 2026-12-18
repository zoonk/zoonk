"use client";

import { type ChallengeStep } from "@zoonk/core/library/challenges/challenge-graph";
import { getChallengeChoiceVerdict } from "@zoonk/core/library/challenges/challenge-run";
import {
  VERDICT_TONE,
  VerdictBar,
  VerdictBarAnswer,
  VerdictBarHeader,
  VerdictBarReason,
  VerdictBarVerdict,
} from "@zoonk/learn/_components/verdict-bar";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { useExtracted } from "next-intl";
import { getChallengeScreenIn } from "../_utils/challenge-progress";
import { useLessonPlayer } from "../lesson-player-context";
import { useChallengeNames } from "../steps/challenge/use-challenge-names";

export function useChallengeVerdict(): ChallengeStep | null {
  const { screen, state } = useLessonPlayer();
  const { step } = screen;

  if (step?.kind !== "challenge") {
    return null;
  }

  const shown = getChallengeScreenIn(state, step);
  return shown.stage === "result" ? shown.step : null;
}

export function getChallengeVerdictTone(pick: ChallengeStep) {
  return VERDICT_TONE[getChallengeChoiceVerdict(pick.choice)];
}

/**
 * A pick's verdict, in the band every check uses: on a miss its heaviest line is the better answer
 * when the case gives one, then the reason.
 */
export function ChallengeVerdict({ pick }: { pick: ChallengeStep }) {
  const t = useExtracted();
  const { screen } = useLessonPlayer();
  const team = screen.step?.kind === "challenge" ? screen.step.content.team : [];
  const { fill } = useChallengeNames(team);
  const verdict = getChallengeChoiceVerdict(pick.choice);
  const { example, text } = pick.choice.note;

  return (
    <VerdictBar aria-label={t("Answer feedback")} tone={VERDICT_TONE[verdict]}>
      <VerdictBarHeader>
        <VerdictBarVerdict verdict={verdict} />
      </VerdictBarHeader>

      {verdict !== "correct" && example && (
        <VerdictBarAnswer>
          <LessonRichText text={fill(example)} />
        </VerdictBarAnswer>
      )}

      <VerdictBarReason>
        <LessonRichText text={fill(text)} />
      </VerdictBarReason>
    </VerdictBar>
  );
}
