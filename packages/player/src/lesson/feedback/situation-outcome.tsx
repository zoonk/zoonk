"use client";

import {
  VerdictBar,
  VerdictBarHeader,
  VerdictBarReason,
  VerdictBarWord,
} from "@zoonk/learn/_components/verdict-bar";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { useExtracted } from "next-intl";
import { SourcedQuote } from "../../components/sourced-quote";
import {
  type LessonPlayerAnswer,
  type LessonStepResult,
  type PlayableLibraryStep,
} from "../lesson-player-types";

type SituationShown = {
  answer: LessonPlayerAnswer | undefined;
  result: LessonStepResult;
  step: PlayableLibraryStep;
};

function getPickedConsequence({ answer, step }: Omit<SituationShown, "result">) {
  if (step.kind !== "hook" || step.content.variant !== "guess" || answer?.kind !== "hook") {
    return null;
  }

  return step.content.options.find((option) => option.id === answer.optionId)?.consequence ?? null;
}

/**
 * A situation's move has no verdict: the band says what the move causes, and a quoted consequence
 * shows the lesson's sentence with its source and what it decides. A picked option stays marked on
 * the screen above, so only a move made with another control is named again here.
 */
export function SituationOutcome({ shown }: { shown: SituationShown }) {
  const t = useExtracted();
  const { answerText, feedback } = shown.result;
  const consequence = getPickedConsequence(shown);
  const text = consequence?.text ?? feedback;

  const picked =
    shown.answer?.kind === "hook" ||
    (shown.answer?.kind === "activity" && shown.answer.answer.kind === "choice");

  const echo = picked ? null : answerText;

  return (
    <VerdictBar aria-label={t("Answer feedback")} tone="neutral">
      {echo && (
        <VerdictBarHeader>
          <VerdictBarWord>
            <LessonRichText text={echo} />
          </VerdictBarWord>
        </VerdictBarHeader>
      )}

      {text && (
        <VerdictBarReason>
          <LessonRichText text={text} />
        </VerdictBarReason>
      )}

      {consequence?.quote && (
        <SourcedQuote
          className="mt-3"
          limit={consequence.quote.limit}
          source={consequence.quote.source}
          text={consequence.quote.text}
        />
      )}
    </VerdictBar>
  );
}
