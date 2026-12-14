"use client";

import { type TestOutResult } from "@zoonk/core/learner/test-out/get-test-out";
import { type TestOutAnswerInput } from "@zoonk/core/learner/test-out/test-out-contract";
import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Eyebrow } from "../_components/eyebrow";
import {
  QuestionActions,
  QuestionDontKnow,
  QuestionMainAction,
} from "../_components/question-actions";
import { QuestionTitle } from "../_components/question-title";
import { AnswersSaveError } from "../_components/save-error";
import { TaskHeaderTitle } from "../_components/task-header";
import { TestWaysOut } from "../_components/test-ways-out";
import { useScreenAtTop } from "../_utils/use-screen-at-top";
import { ContentFeedbackMenu } from "../feedback/content-feedback-menu";
import { type AnswerSender } from "../mistakes/drill/drill-types";
import { usePreloadMath } from "../rich-text/use-preload-math";
import {
  QuestionInputs,
  drawsOwnTitle,
  toTestAnswer,
  toTestInputs,
} from "../session/question-block/question-view";
import { TaskFrame, type TaskFrameAside } from "../shell/task-frame";
import { useAnswerSaves } from "./_utils/use-answer-saves";
import { initialOrderAnswer } from "./initial-order-answer";
import { ItemSupport } from "./item-text";

const PERCENT = 100;

type QuestionsHeader = { closeHref: string; screen: string; title: string };

/** Never says which answer is right. */
export type ChoiceQuestionView = Extract<
  TestOutResult,
  { status: "ready" }
>["testOut"]["questions"][number];

type TestAnswer = TestOutAnswerInput["answer"];

export type ChoiceQuestionAnswer = { answer: TestAnswer; durationMs: number; itemId: string };

/** Each question starts unanswered, except an order, whose shown order is already an answer. */
function useQuestionAnswer(question: ChoiceQuestionView | undefined) {
  const itemId = question?.itemId ?? null;

  const [draft, setDraft] = useState<{ answer: TestAnswer | null; itemId: string | null }>({
    answer: null,
    itemId,
  });

  return [
    (draft.itemId === itemId ? draft.answer : null) ?? initialOrderAnswer(question),
    (answer: TestAnswer | null) => setDraft({ answer, itemId }),
  ] as const;
}

/**
 * Focuses each new question's title, so Enter sends the pick instead of pressing the button the
 * last one was answered with.
 */
function useFocusNewQuestion(itemId: string | null) {
  const container = useRef<HTMLDivElement>(null);
  const shownId = useRef(itemId);

  useEffect(() => {
    const previous = shownId.current;
    shownId.current = itemId;

    if (!itemId || previous === itemId) {
      return;
    }

    // A background save recovered. Only move on from its busy button if the learner stayed there.
    if (previous === null && !document.activeElement?.matches("[data-slot=question-main-action]")) {
      return;
    }

    container.current
      ?.querySelector<HTMLElement>("[data-slot=question-title]")
      ?.focus({ preventScroll: true });
  }, [itemId]);

  return container;
}

function QuestionBody({
  current,
  hint,
  hintBesideAside,
  locked,
  media,
  onAnswer,
  onSelect,
  question,
  selected,
  total,
  trueFalseLabels,
}: {
  current: number;
  hint: string | null | undefined;
  /** The aside says the hint too, where it shows. */
  hintBesideAside: boolean;
  locked: boolean;
  media: React.ReactNode;
  onAnswer: (answer: TestAnswer) => void;
  onSelect: (answer: TestAnswer | null) => void;
  question: ChoiceQuestionView;
  selected: TestAnswer | null;
  total: number;
  trueFalseLabels: TrueFalseLabels;
}) {
  const t = useExtracted();
  const ref = useFocusNewQuestion(locked ? null : question.itemId);

  return (
    <div className="flex flex-col gap-4" ref={ref}>
      <div className="text-muted-foreground flex items-center justify-between gap-3">
        {hint && (
          <Eyebrow className={cn("min-w-0", hintBesideAside && "with-aside:hidden")}>
            {hint}
          </Eyebrow>
        )}
        <p className="ml-auto shrink-0 font-mono text-xs tabular-nums">
          {t("{current, number} of {total, number}", { current, total })}
        </p>
      </div>

      <section className="flex flex-col gap-4" key={question.itemId}>
        {media}

        <ItemSupport context={question.context} image={question.image} visual={question.visual} />

        {!drawsOwnTitle(question.format) && (
          <QuestionTitle tabIndex={-1} text={question.question} />
        )}

        <QuestionInputs
          key={selected && "dontKnow" in selected ? "skipped" : "answer"}
          allowBlank={false}
          disabled={locked}
          onChange={(value) => onSelect(value && toTestAnswer(value))}
          onSubmit={(value) => {
            const sent = toTestAnswer(value);

            if (sent && !locked) {
              onAnswer(sent);
            }
          }}
          order={selected && "order" in selected ? selected.order : undefined}
          question={toTestInputs(question)}
          result={null}
          title={{ tabIndex: -1 }}
          trueFalseLabels={trueFalseLabels}
        />
      </section>
    </div>
  );
}

/** With every answer saved, the run opens ended on its last question, its finish still to send. */
function openedAt(answered: number, total: number) {
  return answered >= total
    ? { index: total - 1, sender: "check" as const }
    : { index: answered, sender: null };
}

export function ChoiceQuestionsRun<Question extends ChoiceQuestionView>({
  answered,
  aside,
  finishFailures,
  finishing,
  header,
  hint,
  onAnswer,
  onFinish,
  questions,
  renderMedia,
  trueFalseLabels,
}: {
  /** Answers already saved: the run goes on from the next question, or ends on the last. */
  answered: number;
  aside?: TaskFrameAside | null;
  /** Sends of the finish that failed in a row, kept for Try again. */
  finishFailures: number;
  /** The finish is being sent. */
  finishing: boolean;
  header: QuestionsHeader;
  hint?: (question: Question) => string | null;
  /** False when the answer wasn't saved. */
  onAnswer: (answer: ChoiceQuestionAnswer) => Promise<boolean>;
  /** After the last answer is saved, or when the learner stops with the answers given. */
  onFinish: () => void;
  questions: readonly Question[];
  /** What a question asks about, above it: a recording or a passage. */
  renderMedia?: (question: Question) => React.ReactNode;
  trueFalseLabels: TrueFalseLabels;
}) {
  const t = useExtracted();
  const total = questions.length;
  const opened = openedAt(answered, total);
  const [index, setIndex] = useState(opened.index);
  const [sender, setSender] = useState<AnswerSender | null>(opened.sender);
  const shownAt = useRef(0);
  const question = questions[index];
  const [selected, setSelected] = useQuestionAnswer(question);
  const itemId = question?.itemId ?? null;
  const saves = useAnswerSaves(onAnswer);
  usePreloadMath(questions);

  useEffect(() => {
    if (itemId) {
      shownAt.current = Date.now();
    }
  }, [itemId]);

  useScreenAtTop(itemId);

  const finish = () => saves.thenDone(onFinish);

  const answer = (choice: TestAnswer, by: AnswerSender) => {
    if (!question) {
      return;
    }

    saves.save({
      answer: choice,
      durationMs: Date.now() - shownAt.current,
      itemId: question.itemId,
    });

    if (index + 1 < total) {
      setIndex(index + 1);
      return;
    }

    setSelected(choice);
    setSender(by);
    finish();
  };

  const isLast = index + 1 >= total;
  const ended = isLast && sender !== null;
  const failed = saves.failures > 0 || finishFailures > 0;
  const held = ended || failed;
  const pending = finishing || (held && saves.saving);
  const locked = pending || held;
  const current = Math.min(index + 1, total);

  return (
    <TaskFrame
      aside={aside}
      exitAsk={index > 0 && <TestWaysOut onStop={finish} waits={pending || failed} />}
      exitHref={header.closeHref}
      footer={
        question && (
          <QuestionsFooter
            failures={Math.max(saves.failures, finishFailures)}
            isLast={isLast}
            locked={locked}
            onDontKnow={() => answer({ dontKnow: true }, "notSure")}
            onNext={() => selected && answer(selected, "check")}
            onRetry={saves.failures > 0 ? saves.retry : finish}
            pending={pending}
            selected={selected !== null}
            sender={sender}
          />
        )
      }
      headerEnd={
        itemId && (
          <ContentFeedbackMenu
            label={t("Question options")}
            screen={header.screen}
            target={{ contentId: itemId, contentKind: "item" }}
          />
        )
      }
      headerTitle={<TaskHeaderTitle title={header.title} />}
      progress={{
        label: t("Question {current, number} of {total, number}", { current, total }),
        value: (index / Math.max(total, 1)) * PERCENT,
      }}
    >
      {question && (
        <QuestionBody
          current={current}
          hint={question && hint?.(question)}
          hintBesideAside={Boolean(aside)}
          locked={locked}
          media={renderMedia?.(question)}
          onAnswer={(sent) => answer(sent, "check")}
          onSelect={setSelected}
          question={question}
          selected={selected}
          total={total}
          trueFalseLabels={trueFalseLabels}
        />
      )}
    </TaskFrame>
  );
}

function QuestionsFooter({
  failures,
  isLast,
  locked,
  onDontKnow,
  onNext,
  onRetry,
  pending,
  selected,
  sender,
}: {
  /** Saves that failed in a row, an answer's or the finish's, kept for Try again. */
  failures: number;
  isLast: boolean;
  /** A failed save holds the test as it is: only its Try again sends the answers on. */
  locked: boolean;
  onDontKnow: () => void;
  onNext: () => void;
  onRetry: () => void;
  pending: boolean;
  selected: boolean;
  sender: AnswerSender | null;
}) {
  return (
    <>
      {failures > 0 && !pending && <AnswersSaveError failures={failures} onRetry={onRetry} />}
      <QuestionActions>
        <QuestionDontKnow
          busy={pending && sender === "notSure"}
          disabled={locked}
          onPress={onDontKnow}
        />
        <QuestionMainAction
          action={isLast ? "finish" : "next"}
          busy={pending && sender !== "notSure"}
          disabled={locked || !selected}
          onPress={onNext}
        />
      </QuestionActions>
    </>
  );
}
