"use client";

import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { type FinishedChapter } from "@zoonk/core/sessions/completion-contract";
import { type ProgressCelebration } from "@zoonk/core/sessions/progress-celebration";
import { NOTHING_REACHED } from "@zoonk/core/sessions/reached";
import { CelebrationScope } from "@zoonk/ui/hooks/use-celebration";
import { useExtracted } from "next-intl";
import { useMemo, useState, useTransition } from "react";
import { type UnsentAnswers } from "../_components/save-error";
import { StepCard, StepDetail, StepHeader, StepTitle } from "../_components/step-card";
import { Steps } from "../_components/steps";
import { TaskMeta } from "../_components/task-meta";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { FinishedChapterMoment } from "../mind-maps/finished-chapter-map";
import { useSkippedLessonsSentences } from "../plan/use-skipped-lessons-sentences";
import { DayMoment, StepWithDayMoment } from "../session/day-moment";
import { type MomentCeremony, getCeremonyMoment } from "../session/moment-ceremony";
import { TaskMainLink } from "../shell/task-frame";
import { clearAnswerDraft, keepDraftRequestId } from "./_utils/answer-draft";
import { type ChoiceQuestionView } from "./choice-question";
import { type ChoiceQuestionAnswer, ChoiceQuestionsRun } from "./choice-questions-run";
import { useTestOutAside, useTestOutRule } from "./test-out-aside";
import { UndoButton } from "./undo-button";

export type TestOutOutcome =
  | (ProgressCelebration & {
      /** For its undo; null when nothing was skipped. */
      changeId: string | null;
      correct: number;
      finishedChapter: FinishedChapter | null;
      passed: boolean;
      skippedLessons: number;
      total: number;
    })
  | null;

type GradedTestOut = NonNullable<TestOutOutcome>;

export type TestOutRecord = Omit<GradedTestOut, keyof ProgressCelebration | "finishedChapter"> & {
  undone: boolean;
};

export type TestOutTest = {
  passMark: number;
  questions: ChoiceQuestionView[];
  trueFalseLabels: TrueFalseLabels;
};

function useResultDetail({ outcome, undone }: { outcome: GradedTestOut; undone: boolean }) {
  const t = useExtracted();
  const { back } = useSkippedLessonsSentences();

  if (!outcome.passed) {
    return t("The chapter stays in your plan, and your answers help it start at the right level.");
  }

  if (undone) {
    return back(outcome.skippedLessons);
  }

  return t({
    description: 'The learner passed this chapter\'s test. "It" is the chapter.',
    message:
      "{lessons, plural, =0 {Your plan already skips it.} one {Your plan skips # lesson you already know.} other {Your plan skips # lessons you already know.}}",
    values: { lessons: outcome.skippedLessons },
  });
}

function ResultStep({
  buddy,
  outcome,
  undone,
}: {
  buddy?: LearnBuddy | null;
  outcome: GradedTestOut;
  undone: boolean;
}) {
  const t = useExtracted();
  const detail = useResultDetail({ outcome, undone });

  return (
    <StepWithDayMoment
      dayMoment={
        <>
          <DayMoment
            buddy={buddy}
            ceremony={outcome.ceremony}
            missionMoment={null}
            reached={outcome.reached}
          />
          {!undone && <FinishedChapterMoment chapter={outcome.finishedChapter} />}
        </>
      }
    >
      <StepCard aria-live="polite" role="status">
        <StepHeader>
          <StepTitle>
            {outcome.passed ? t("You passed the test") : t("Not yet, and that's fine")}
          </StepTitle>
          <StepDetail>{detail}</StepDetail>
        </StepHeader>

        <TaskMeta
          facts={[
            t(
              "{correct, plural, =0 {# of {total, number} right} one {# of {total, number} right} other {# of {total, number} right}}",
              { correct: outcome.correct, total: outcome.total },
            ),
          ]}
        />
      </StepCard>
    </StepWithDayMoment>
  );
}

function TestOutResult({
  buddy,
  closeHref,
  onUndo,
  outcome,
  renderCeremony,
  undone = false,
}: {
  buddy?: LearnBuddy | null;
  closeHref: string;
  onUndo: (changeId: string) => Promise<boolean>;
  outcome: GradedTestOut;
  renderCeremony?: MomentCeremony;
  undone?: boolean;
}) {
  const t = useExtracted();
  const [undo, setUndo] = useState<"done" | "failed" | null>(undone ? "done" : null);
  const [isPending, startTransition] = useTransition();
  const { changeId } = outcome;

  const runUndo = () => {
    if (!changeId) {
      return;
    }

    startTransition(async () => {
      const done = await onUndo(changeId).catch(() => false);
      setUndo(done ? "done" : "failed");
    });
  };

  return (
    <Steps
      exitHref={closeHref}
      finalAction={
        <>
          {changeId && undo !== "done" && (
            <UndoButton failed={undo === "failed"} onUndo={runUndo} pending={isPending} />
          )}
          <TaskMainLink href={closeHref}>{t("Continue")}</TaskMainLink>
        </>
      }
      items={[
        {
          content: <ResultStep buddy={buddy} outcome={outcome} undone={undo === "done"} />,
          id: "result",
          moment: getCeremonyMoment({ moments: outcome, render: renderCeremony }),
        },
      ]}
    />
  );
}

function TestOutQuestions({
  chapterTitle,
  closeHref,
  draftKey,
  lessonsLeft,
  onFinish,
  pending,
  test,
  unsent,
}: {
  chapterTitle: string;
  closeHref: string;
  draftKey?: string;
  lessonsLeft: number | null;
  onFinish: (answers: ChoiceQuestionAnswer[]) => void;
  pending: boolean;
  test: TestOutTest;
  unsent: UnsentAnswers<ChoiceQuestionAnswer[]> | null;
}) {
  const t = useExtracted();
  const { label, rule } = useTestOutRule(test.passMark);
  const aside = useTestOutAside({ chapterTitle, lessonsLeft, rule });

  return (
    <ChoiceQuestionsRun
      aside={aside}
      draftKey={draftKey}
      header={{
        closeHref,
        screen: "test-out",
        title: t("Test: {chapter}", { chapter: chapterTitle }),
      }}
      hint={(question) => (question === test.questions[0] ? label : null)}
      onFinish={onFinish}
      pending={pending}
      questions={test.questions}
      trueFalseLabels={test.trueFalseLabels}
      unsent={unsent}
    />
  );
}

export function TestOutRun({
  buddy,
  chapterTitle,
  closeHref,
  draftKey,
  lessonsLeft = null,
  onSubmit,
  onUndo,
  recorded = null,
  renderCeremony,
  test,
}: {
  buddy?: LearnBuddy | null;
  chapterTitle: string;
  closeHref: string;
  draftKey?: string;
  lessonsLeft?: number | null;
  /**
   * `requestId` is kept with the answers until graded, so a retry, even after a reload, counts the
   * test once.
   */
  onSubmit: (input: {
    answers: ChoiceQuestionAnswer[];
    requestId: string;
  }) => Promise<TestOutOutcome>;
  /** False when it didn't work. */
  onUndo: (changeId: string) => Promise<boolean>;
  recorded?: TestOutRecord | null;
  renderCeremony?: MomentCeremony;
  test: TestOutTest | null;
}) {
  const [outcome, setOutcome] = useState<GradedTestOut | null>(null);
  const [unsent, setUnsent] = useState<UnsentAnswers<ChoiceQuestionAnswer[]> | null>(null);
  const [isPending, startTransition] = useTransition();
  const ownId = useMemo(() => crypto.randomUUID(), []);

  const submit = (answers: ChoiceQuestionAnswer[]) =>
    startTransition(async () => {
      const requestId = draftKey ? keepDraftRequestId({ fallback: ownId, key: draftKey }) : ownId;
      const graded = await onSubmit({ answers, requestId }).catch(() => null);

      // Only graded answers clear the draft and its id, so a failed send retries as the same test.
      if (graded && draftKey) {
        clearAnswerDraft(draftKey);
      }

      setUnsent((last) => (graded ? null : { answers, failures: (last?.failures ?? 0) + 1 }));
      setOutcome(graded);
    });

  const shown =
    outcome ??
    (recorded && {
      ...recorded,
      ceremony: null,
      certificates: [],
      finishedChapter: null,
      reached: NOTHING_REACHED,
    });

  if (shown) {
    return (
      // A recorded result was celebrated when it was sent: opened again, it shows its end state.
      <CelebrationScope play={outcome !== null}>
        <TestOutResult
          buddy={buddy}
          closeHref={closeHref}
          onUndo={onUndo}
          outcome={shown}
          renderCeremony={renderCeremony}
          undone={!outcome && recorded?.undone}
        />
      </CelebrationScope>
    );
  }

  return (
    test && (
      <TestOutQuestions
        chapterTitle={chapterTitle}
        closeHref={closeHref}
        draftKey={draftKey}
        lessonsLeft={lessonsLeft}
        onFinish={submit}
        pending={isPending}
        test={test}
        unsent={unsent}
      />
    )
  );
}
