"use client";

import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { usePreloadSorting } from "../_components/sortable-list";
import { TaskHeaderTitle } from "../_components/task-header";
import { TestWaysOut } from "../_components/test-ways-out";
import { useQuestionClock } from "../_utils/use-activity-clock";
import { useScreenAtTop } from "../_utils/use-screen-at-top";
import { ContentFeedbackMenu } from "../feedback/content-feedback-menu";
import { type AnswerSender } from "../mistakes/drill/drill-types";
import { usePreloadMath } from "../rich-text/use-preload-math";
import { toTestAnswer, toTestInputs } from "../session/question-block/question-view";
import { TaskFrame, type TaskFrameAside } from "../shell/task-frame";
import { useAnswerSaves } from "./_utils/use-answer-saves";
import { getTestProgress } from "./test-progress";
import {
  type ChoiceQuestionAnswer,
  type ChoiceQuestionView,
  type TestAnswer,
  TestQuestionBody,
  TestQuestionFooter,
  useQuestionAnswer,
} from "./test-question";

type QuestionsHeader = { closeHref: string; screen: string; title: string };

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
  aside?: (first: boolean) => TaskFrameAside;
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
  const clock = useQuestionClock();
  const question = questions[index];
  const [selected, setSelected] = useQuestionAnswer(question);
  const itemId = question?.itemId ?? null;
  const saves = useAnswerSaves(onAnswer);
  usePreloadMath(questions);
  usePreloadSorting(questions);

  useScreenAtTop(itemId);

  const finish = () => saves.thenDone(onFinish);

  const answer = (choice: TestAnswer, by: AnswerSender) => {
    if (!question) {
      return;
    }

    saves.save({ answer: choice, durationMs: clock.durationMs(), itemId: question.itemId });

    if (index + 1 < total) {
      clock.restart();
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

  return (
    <TaskFrame
      aside={aside?.(index === 0)}
      exitAsk={!ended && index > 0 && <TestWaysOut onStop={finish} waits={pending || failed} />}
      exitHref={header.closeHref}
      footer={
        question && (
          <TestQuestionFooter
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
        label: t("Question {current, number} of {total, number}", { current: index + 1, total }),
        ...getTestProgress({ answered: ended ? total : index, total }),
      }}
    >
      {question && (
        <TestQuestionBody
          hint={hint?.(question)}
          inputs={toTestInputs(question)}
          locked={locked}
          media={renderMedia?.(question)}
          onAnswer={(sent) => answer(sent, "check")}
          onSelect={setSelected}
          question={question}
          selected={selected}
          toAnswer={toTestAnswer}
          trueFalseLabels={trueFalseLabels}
        />
      )}
    </TaskFrame>
  );
}
