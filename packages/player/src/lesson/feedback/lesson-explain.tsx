"use client";

import { isSituationStep } from "@zoonk/core/lesson-player/lesson-run";
import { DiffLines } from "@zoonk/learn/_components/diff-lines";
import { FeedbackLine } from "@zoonk/learn/_components/feedback-line";
import { getVerdictReason } from "@zoonk/learn/_utils/verdict-reason";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import { useExtracted } from "next-intl";
import { ActivityExplain, activityExplains } from "../../activities/activity-explain";
import { LessonCitationLine } from "../_components/lesson-citation";
import { splitQuestionData } from "../_utils/lesson-aside";
import { isLanguageStep } from "../_utils/lesson-steps";
import { LessonRecapSection, useHasRecap } from "../lesson-aside";
import { useLessonPlayerConfig } from "../lesson-player-context";
import { type LessonStepResult, type PlayableLibraryStep } from "../lesson-player-types";
import { WordHints } from "../steps/word-hints";
import { ExplainAnswer } from "./explain-answer";
import {
  ANSWER_LENGTH,
  type BarAnswer,
  BarAnswerText,
  getBarAnswer,
  getPickedText,
  getRightReason,
  getUnplacedCorrections,
} from "./lesson-correction";
import { LessonKeyPoints } from "./lesson-key-points";
import { type ShownVerdict, getVerdict } from "./lesson-verdict";
import { ReplyConversation } from "./reply-conversation";

function getQuestion(step: PlayableLibraryStep): string | null {
  if (isLanguageStep(step)) {
    return null;
  }

  if (step.kind === "activity") {
    return step.content.prompt;
  }

  if (step.kind === "check" || step.kind === "typedAnswer") {
    return splitQuestionData(step.content.question).question;
  }

  return step.kind === "hook" && step.content.variant === "guess"
    ? splitQuestionData(step.content.question).question
    : null;
}

function checkedBoard({ answer, result, step }: ShownVerdict) {
  if (step.kind !== "activity" || !result.checked) {
    return null;
  }

  return {
    answer: answer?.kind === "activity" ? answer.answer : null,
    content: step.content,
    isCorrect: result.isCorrect,
  };
}

function getWordHints(step: PlayableLibraryStep) {
  const hints = "wordHints" in step ? step.wordHints : null;
  return hints?.note || hints?.pronunciationTip ? hints : null;
}

function getKeyPoints(result: LessonStepResult): LessonStepResult["keyPoints"] {
  if (!result.keyPoints || !result.feedback || result.corrections.length > 0) {
    return result.keyPoints;
  }

  const allMet = result.keyPoints.every((point) => point.met);
  return allMet === result.isCorrect ? result.keyPoints : null;
}

/**
 * A word or a number is Explain's title, a sentence reads at the bar's own answer size, and a
 * passage is text to read: the answer is never larger than a title, and never a wall of bold.
 */
const TITLE_LENGTH = 40;

function getAnswerClass({ length, titled }: { length: number; titled: boolean }): string {
  if (titled && length <= TITLE_LENGTH) {
    return "text-title";
  }

  return length <= ANSWER_LENGTH
    ? "text-xl leading-7 font-semibold tracking-[-0.02em] wrap-break-word"
    : "text-reading leading-relaxed wrap-break-word";
}

function getAnswerLength(answer: BarAnswer): number {
  return answer.kind === "diff"
    ? answer.parts.reduce((length, part) => length + part.text.length, 0)
    : answer.text.length;
}

function canAskWhy({ result, step }: ShownVerdict): boolean {
  return (
    step.kind === "typedAnswer" && result.checked && !result.isCorrect && Boolean(result.answerText)
  );
}

/**
 * Whether Explain has anything the bar doesn't already say. `boardMisses` are the pairs a match
 * board's learner first confused.
 */
export function useExplains({
  boardMisses,
  shown,
}: {
  boardMisses: React.ReactNode;
  shown: ShownVerdict | null;
}): boolean {
  const { adapters, lesson } = useLessonPlayerConfig();
  const hasRecap = useHasRecap();

  if (!shown || shown.fixing || shown.result.disputed || isSituationStep(shown.step)) {
    return false;
  }

  const { result, step } = shown;
  const answer = getBarAnswer(shown);
  const board = checkedBoard(shown);
  const { more } = getVerdictReason({ feedback: result.feedback, language: lesson.language });
  const inlineSample = step.kind === "typedAnswer" && getVerdict(shown) === "sampleAnswer";
  const longAnswer = Boolean(result.correctAnswer) && answer?.kind !== "text" && !inlineSample;

  return [
    more,
    longAnswer && !result.isCorrect && answer?.kind !== "diff",
    result.isCorrect && Boolean(result.correctAnswer),
    getUnplacedCorrections(shown).length > 0,
    Boolean(getKeyPoints(result)),
    Boolean(getRightReason(shown)),
    Boolean(getWordHints(step)),
    canAskWhy(shown) && Boolean(adapters.explainAnswer),
    Boolean(boardMisses),
    Boolean(board && activityExplains(board)),
    hasRecap,
    step.kind === "reply",
    !isLanguageStep(step) && Boolean(step.citation),
  ].some(Boolean);
}

function Labeled({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-muted-foreground text-sm font-medium">{label}</p>
      <div className="text-reading leading-relaxed">{children}</div>
    </div>
  );
}

function ExplainHead({ asked, shown }: { asked: boolean; shown: ShownVerdict }) {
  const { result, step } = shown;
  const question = asked ? null : getQuestion(step);
  const answer = getBarAnswer(shown);
  const right = result.checked && !result.isCorrect ? result.correctAnswer : null;

  return (
    <>
      {question && (
        <p className="text-muted-foreground text-sm">
          <LessonRichText text={question} />
        </p>
      )}

      {answer?.kind === "diff" && (
        <p className={getAnswerClass({ length: getAnswerLength(answer), titled: false })}>
          <FeedbackLine kind="rightAnswer">
            <BarAnswerText answer={answer} />
          </FeedbackLine>
        </p>
      )}

      {answer?.kind !== "diff" && right && (
        <div className={getAnswerClass({ length: right.length, titled: true })}>
          <FeedbackLine kind="rightAnswer" block>
            <RichTextBlocks text={right} />
          </FeedbackLine>
        </div>
      )}

      {result.isCorrect && result.correctAnswer && (
        <div className="text-reading leading-relaxed">
          <FeedbackLine
            kind="alsoCorrect"
            labelClassName="text-muted-foreground text-sm font-medium"
          >
            <LessonRichText text={result.correctAnswer} />
          </FeedbackLine>
        </div>
      )}

      {!result.checked && result.correctAnswer && (
        <div className="text-reading leading-relaxed">
          <RichTextBlocks text={result.correctAnswer} />
        </div>
      )}
    </>
  );
}

/**
 * Everything a verdict leaves out of the bar, for Explain's panel: the answer in full, the whole
 * reason, the points a written answer made and missed, the pairs first confused, the word's hints,
 * why this answer misses, the lesson's own screen and its source. The buddy's ask stays the bar's.
 * `asked` is the question in sight right above it, which it then doesn't repeat.
 */
export function LessonExplain({
  asked = false,
  boardMisses,
  shown,
}: {
  asked?: boolean;
  boardMisses: React.ReactNode;
  shown: ShownVerdict;
}) {
  const t = useExtracted();
  const { result, step } = shown;
  const keyPoints = getKeyPoints(result);
  const rightReason = getRightReason(shown);
  const picked = getPickedText(shown);
  const hints = getWordHints(step);
  const board = checkedBoard(shown);
  const corrections = getUnplacedCorrections(shown);

  return (
    <>
      <ExplainHead asked={asked} shown={shown} />

      {result.spelling && (
        <div className="text-reading leading-relaxed">
          <FeedbackLine kind="spelled" labelClassName="text-muted-foreground text-sm font-medium">
            <LessonRichText text={result.spelling} />
          </FeedbackLine>
        </div>
      )}

      {corrections.length > 0 && (
        <DiffLines
          labels={{ added: t("Correct answer"), removed: t("Your answer") }}
          lines={corrections.flatMap((correction) => [
            { kind: "removed" as const, text: correction.wrong },
            { kind: "added" as const, text: correction.right },
          ])}
        />
      )}

      {keyPoints && <LessonKeyPoints keyPoints={keyPoints} />}

      {rightReason && (
        <div className="text-reading leading-relaxed">
          <RichTextBlocks text={rightReason} />
        </div>
      )}

      {(result.checked || result.answerText === null) &&
        result.feedback &&
        (rightReason && picked ? (
          <Labeled label={t("Your answer")}>
            <LessonRichText text={picked} />
            <RichTextBlocks text={result.feedback} />
          </Labeled>
        ) : (
          <div className="text-reading leading-relaxed">
            <RichTextBlocks text={result.feedback} />
          </div>
        ))}

      {boardMisses}

      {board && <ActivityExplain {...board} />}

      {hints && <WordHints hints={hints} />}

      {step.kind === "reply" && <ReplyConversation shown={shown} step={step} />}

      {canAskWhy(shown) && result.answerText && (
        <ExplainAnswer answer={result.answerText} stepId={step.id} />
      )}

      <LessonRecapSection />
      {!isLanguageStep(step) && <LessonCitationLine citation={step.citation} />}
    </>
  );
}
