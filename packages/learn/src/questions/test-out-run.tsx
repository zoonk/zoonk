"use client";

import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { type FinishedChapter } from "@zoonk/core/sessions/completion-contract";
import { type ProgressCelebration } from "@zoonk/core/sessions/progress-celebration";
import { NOTHING_REACHED } from "@zoonk/core/sessions/reached";
import { CelebrationScope } from "@zoonk/ui/hooks/use-celebration";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { afterPageLoad } from "@zoonk/utils/after-page-load";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { createOnDemandTaskScreen } from "../shell/on-demand-task-screen";
import {
  type ChoiceQuestionAnswer,
  type ChoiceQuestionView,
  ChoiceQuestionsRun,
} from "./choice-questions-run";
import { ItemSetStimulus } from "./item-set-stimulus";
import { useTestOutAside, useTestOutRule } from "./test-out-aside";

/** The questions come first, so the result's code loads after the page and is in before they end. */
const testOutResult = createOnDemand(() => import("./test-out-result"));
const ResultWhenLoaded = createOnDemandTaskScreen(testOutResult);

export type TestOutOutcome =
  | (ProgressCelebration & {
      /** Fewer than `total` when the learner stopped early. */
      answered: number;
      /** For its undo; null when nothing was skipped. */
      changeId: string | null;
      correct: number;
      finishedChapter: FinishedChapter | null;
      /** The onboarding missions after it, naming those a chapter test finished. */
      onboardingMissions?: OnboardingMissionsView | null;
      passed: boolean;
      skippedLessons: number;
      /** The test's questions. */
      total: number;
    })
  | null;

export type GradedTestOut = NonNullable<TestOutOutcome>;

export type TestOutRecord = Omit<GradedTestOut, keyof ProgressCelebration | "finishedChapter"> & {
  undone: boolean;
};

export type TestOutTest = {
  /** Answers already saved. */
  answered: number;
  id: string;
  questions: ChoiceQuestionView[];
  trueFalseLabels: TrueFalseLabels;
};

function TestOutQuestions({
  closeHref,
  finishFailures,
  finishing,
  lessonsAhead,
  onAnswer,
  onFinish,
  test,
  title,
}: {
  closeHref: string;
  finishFailures: number;
  finishing: boolean;
  lessonsAhead: number;
  onAnswer: (answer: ChoiceQuestionAnswer) => Promise<boolean>;
  onFinish: () => void;
  test: TestOutTest;
  /** What the test covers: a chapter's name, or a language and its level. */
  title: string;
}) {
  const t = useExtracted();
  const { label, rule } = useTestOutRule(lessonsAhead);
  const aside = useTestOutAside({ lessonsAhead, rule, title });

  return (
    <ChoiceQuestionsRun
      answered={test.answered}
      aside={aside}
      finishFailures={finishFailures}
      finishing={finishing}
      header={{ closeHref, screen: "test-out", title: t("Test: {chapter}", { chapter: title }) }}
      hint={(question) => (question === test.questions[0] ? label : null)}
      renderMedia={(question) =>
        question.set && (
          <ItemSetStimulus askedIn={`${test.id}:${question.itemId}`} set={question.set} />
        )
      }
      onAnswer={onAnswer}
      onFinish={onFinish}
      questions={test.questions}
      trueFalseLabels={test.trueFalseLabels}
    />
  );
}

export function TestOutRun({
  buddy,
  closeHref,
  lessonsAhead = 0,
  onAnswer,
  onFinish,
  onUndo,
  recorded = null,
  test,
  title,
}: {
  buddy?: LearnBuddy | null;
  closeHref: string;
  lessonsAhead?: number;
  /** Saves one answer; false when it wasn't saved. */
  onAnswer: (answer: ChoiceQuestionAnswer) => Promise<boolean>;
  /** Ends the test with the answers saved; null when it couldn't. */
  onFinish: () => Promise<TestOutOutcome>;
  /** False when it didn't work. */
  onUndo: (changeId: string) => Promise<boolean>;
  recorded?: TestOutRecord | null;
  test: TestOutTest | null;
  title: string;
}) {
  const [outcome, setOutcome] = useState<GradedTestOut | null>(null);

  // Every answer saved without a result: the finish didn't arrive, so it opens on its Try again.
  const [failures, setFailures] = useState(() =>
    test && test.answered >= test.questions.length ? 1 : 0,
  );

  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    void afterPageLoad().then(() => testOutResult.load());
  }, []);

  const finish = () =>
    startTransition(async () => {
      const graded = await untilNavigation(
        onFinish().then(async (result) => {
          if (result) {
            await testOutResult.load();
          }

          return result;
        }),
      ).catch(() => null);

      if (graded === LEFT) {
        return;
      }

      setFailures((count) => (graded ? 0 : count + 1));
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
        <ResultWhenLoaded
          exitHref={closeHref}
          render={({ TestOutResult }) => (
            <TestOutResult
              buddy={buddy}
              closeHref={closeHref}
              onUndo={onUndo}
              outcome={shown}
              undone={!outcome && recorded?.undone}
            />
          )}
        />
      </CelebrationScope>
    );
  }

  if (!test) {
    return null;
  }

  return (
    <TestOutQuestions
      closeHref={closeHref}
      finishFailures={failures}
      finishing={isPending}
      lessonsAhead={lessonsAhead}
      onAnswer={onAnswer}
      onFinish={finish}
      test={test}
      title={title}
    />
  );
}
