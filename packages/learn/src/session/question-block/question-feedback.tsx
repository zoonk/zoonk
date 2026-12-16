"use client";

import { type LessonStepAnswer } from "@zoonk/core/lesson-player/contract";
import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { formatMathAnswer } from "@zoonk/utils/math-answer";
import { useExtracted } from "next-intl";
import { type DiffLine, DiffLines } from "../../_components/diff-lines";
import { FeedbackLine } from "../../_components/feedback-line";
import { ItemCitationNote } from "../../_components/item-citation";
import { firstMisses } from "../../_components/match-board-state";
import { MatchMisses } from "../../_components/match-misses";
import {
  VERDICT_TONE,
  type Verdict,
  VerdictBar,
  VerdictBarAnswer,
  VerdictBarCount,
  VerdictBarHeader,
  VerdictBarReason,
  VerdictBarVerdict,
  type VerdictTone,
} from "../../_components/verdict-bar";
import { VerdictBarEnd } from "../../_components/verdict-bar-end";
import { VerdictExplainRow } from "../../_components/verdict-explain";
import { useCountOf } from "../../_utils/count-of";
import { useAppLocale } from "../../_utils/locale";
import { getVerdictReason } from "../../_utils/verdict-reason";
import { ItemLine, ItemText } from "../../questions/item-text";
import { useTrueFalseLabels } from "../../questions/use-true-false-labels";
import {
  type StudyAnswerFeedback,
  type StudyQuestion,
  type StudyQuestionAnswer,
} from "../session-types";
import { isWordBoard } from "./is-word-board";

/**
 * An answer as feedback shows it: picked options, pairs and numbers as item text with their
 * formulas, and a typed answer exactly as typed, since it's plain text (`__init__` keeps its
 * underscores).
 */
export function useAnswerLine(trueFalseLabels: TrueFalseLabels) {
  const locale = useAppLocale();
  const { answerLabel } = useTrueFalseLabels(trueFalseLabels);

  function itemText({
    answer,
    question,
  }: {
    answer: Exclude<StudyQuestionAnswer, { text: string }>;
    question: CheckedQuestion["question"];
  }): string | null {
    if ("selectedIndex" in answer) {
      const option = question.options?.[answer.selectedIndex];
      return option ?? null;
    }

    if ("selectedIndexes" in answer || "order" in answer) {
      const [picks, separator] =
        "order" in answer ? [answer.order, " → "] : [answer.selectedIndexes, "; "];

      return picks.map((index) => question.options?.[index] ?? "").join(separator);
    }

    if ("isTrue" in answer) {
      return answerLabel(answer.isTrue);
    }

    if ("matches" in answer) {
      return (question.left ?? [])
        .map((entry, index) => {
          const match = question.right?.[answer.matches[index] ?? -1] ?? "";
          return `${entry} → ${match}`;
        })
        .join("; ");
    }

    if ("number" in answer) {
      return formatMathAnswer({
        language: question.entry?.locale ?? locale,
        unit: question.unit?.symbol ?? null,
        value: answer.number,
      });
    }

    return null;
  }

  return function answerLine({
    answer,
    formattedAnswer,
    question,
  }: {
    answer: StudyQuestionAnswer | null;
    formattedAnswer?: string;
    question: CheckedQuestion["question"];
  }): React.ReactNode {
    if (!answer) {
      return null;
    }

    if ("number" in answer && formattedAnswer) {
      return <ItemLine locale={question.entry?.locale} text={formattedAnswer} />;
    }

    if ("text" in answer) {
      return answer.text || null;
    }

    const text = itemText({ answer, question });
    return text === null ? null : <ItemLine locale={question.entry?.locale} text={text} />;
  };
}

export function WorkedSteps({ locale, steps }: { locale?: string; steps: string[] }) {
  const t = useExtracted();

  if (steps.length === 0) {
    return null;
  }

  const lines = steps.map((step, index): DiffLine => ({
    kind: index === steps.length - 1 ? "result" : "context",
    text: <ItemLine locale={locale} text={step} />,
  }));

  return (
    <div className="flex flex-col">
      <p className="sr-only">{t("How to solve it")}</p>
      <DiffLines
        className="font-sans"
        labels={{ added: t("Result"), removed: t("Your step") }}
        lines={lines}
      />
    </div>
  );
}

/** A checked question, as the session's block and the notebook's practice both hold it. */
export type CheckedQuestion = {
  answer: StudyQuestionAnswer | LessonStepAnswer;
  feedback: Pick<
    StudyAnswerFeedback,
    "correctAnswer" | "explanation" | "formattedAnswer" | "isCorrect"
  > & { blank?: boolean; workedSteps: string[] };
  question: Pick<StudyQuestion, "left" | "options" | "right" | "unit"> &
    Partial<Pick<StudyQuestion, "capsuleKey" | "citation" | "entry" | "key">>;
  trueFalseLabels: TrueFalseLabels;
};

/**
 * A blank is neither right nor wrong, never red, and the learner's own "I don't know yet" is never
 * called "Not quite".
 */
function getVerdict({ answer, feedback }: CheckedQuestion): Verdict {
  if (feedback.isCorrect) {
    return "correct";
  }

  if (feedback.blank) {
    return "blank";
  }

  return "dontKnow" in answer ? "sampleAnswer" : "incorrect";
}

export function correctedMatchTotal({ answer, feedback, question }: CheckedQuestion): number {
  return !isWordBoard(question) &&
    feedback.isCorrect &&
    "misses" in answer &&
    answer.misses?.length === 1
    ? (question.key?.length ?? 0)
    : 0;
}

export function getQuestionTone(checked: CheckedQuestion): VerdictTone {
  return VERDICT_TONE[getVerdict(checked)];
}

/**
 * The right answer after a miss. A board checked pair by pair lays out its own pairs, so it has
 * none; an order or a set of pairs is a list, which Explain shows whole (`listed`) while the bar
 * keeps its one line for an option, a number or a word.
 */
function getRightAnswer({ feedback, question }: CheckedQuestion) {
  const answer = feedback.isCorrect || question.key ? null : feedback.correctAnswer;
  const listed = answer !== null && ("order" in answer || "matches" in answer);
  return { answer, listed };
}

function hasMatchMisses({ answer }: CheckedQuestion): boolean {
  return (
    "misses" in answer && Boolean(answer.misses) && firstMisses(answer.misses ?? []).length > 0
  );
}

/** The pairs a board checked pair by pair first got wrong: the solved board shows each pair as it is. */
function AnswerMatchMisses({ answer, question }: Pick<CheckedQuestion, "answer" | "question">) {
  if (!("misses" in answer) || !answer.misses) {
    return null;
  }

  const cards = (side: "left" | "right") => (side === "left" ? question.left : question.right);

  return (
    <MatchMisses
      misses={answer.misses}
      renderCard={(side, index) => <ItemLine text={cards(side)?.[index] ?? ""} />}
    />
  );
}

/**
 * Whether Explain has anything the bar doesn't already say. `notes` is what the screen adds to it,
 * such as a drill's trap.
 */
export function useQuestionExplains({
  checked,
  notes = false,
}: {
  checked: CheckedQuestion | null;
  notes?: boolean;
}): boolean {
  const locale = useAppLocale();

  if (!checked) {
    return false;
  }

  const { feedback, question } = checked;
  const { more } = getVerdictReason({ feedback: feedback.explanation, language: locale });

  return [
    more,
    getRightAnswer(checked).listed,
    !isWordBoard(checked.question) && hasMatchMisses(checked),
    feedback.workedSteps.length > 0,
    Boolean(question.citation),
    notes,
  ].some(Boolean);
}

/**
 * A checked question's verdict for the bottom bar's band: the small label with `end` closing its
 * line (a streak, the notebook's mark), the right answer on a miss as its heaviest line, one
 * reason, and the row that opens everything else (`explains`).
 */
export function QuestionVerdict({
  checked,
  end,
  explains,
}: {
  checked: CheckedQuestion;
  end?: React.ReactNode;
  explains: boolean;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const answerLine = useAnswerLine(checked.trueFalseLabels);
  const right = getRightAnswer(checked);

  const line = right.listed
    ? null
    : answerLine({
        answer: right.answer,
        formattedAnswer: checked.feedback.formattedAnswer,
        question: checked.question,
      });

  const { reason } = getVerdictReason({ feedback: checked.feedback.explanation, language: locale });
  const countOf = useCountOf();
  const total = correctedMatchTotal(checked);

  return (
    <VerdictBar aria-label={t("Answer feedback")} tone={getQuestionTone(checked)}>
      <VerdictBarHeader>
        <VerdictBarVerdict verdict={getVerdict(checked)} />
        <VerdictBarEnd>
          {total > 1 && <VerdictBarCount>{countOf(total - 1, total)}</VerdictBarCount>}
          {end}
        </VerdictBarEnd>
      </VerdictBarHeader>

      {line && <VerdictBarAnswer>{line}</VerdictBarAnswer>}

      {reason && (
        <VerdictBarReason>
          <ItemLine locale={checked.question.entry?.locale} text={reason} />
        </VerdictBarReason>
      )}

      {explains && <VerdictExplainRow />}
    </VerdictBar>
  );
}

/**
 * Everything a question's verdict leaves out of the bar, for Explain's panel: a listed answer, the
 * pairs first confused, the whole explanation, the worked steps, the source, and what the screen
 * adds (`children`).
 */
export function QuestionExplain({
  checked,
  children,
}: {
  checked: CheckedQuestion;
  children?: React.ReactNode;
}) {
  const answerLine = useAnswerLine(checked.trueFalseLabels);
  const { answer, feedback, question } = checked;
  const right = getRightAnswer(checked);
  const listed = right.listed ? answerLine({ answer: right.answer, question }) : null;

  return (
    <>
      {listed && (
        <div className="text-reading leading-relaxed">
          <FeedbackLine
            kind="rightAnswer"
            labelClassName="text-muted-foreground text-sm font-medium"
          >
            {listed}
          </FeedbackLine>
        </div>
      )}

      <AnswerMatchMisses answer={answer} question={question} />

      {feedback.explanation && (
        <div className="text-reading leading-relaxed">
          <ItemText locale={question.entry?.locale} text={feedback.explanation} />
        </div>
      )}

      <WorkedSteps locale={question.entry?.locale} steps={feedback.workedSteps} />

      {question.citation && (
        <ItemCitationNote citation={question.citation} className="text-muted-foreground text-xs" />
      )}

      {children}
    </>
  );
}
