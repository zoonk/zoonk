"use client";

import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { type FinishedChapter } from "@zoonk/core/sessions/completion-contract";
import { type ProgressCelebration } from "@zoonk/core/sessions/progress-celebration";
import { NOTHING_REACHED } from "@zoonk/core/sessions/reached";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { CelebrationScope } from "@zoonk/ui/hooks/use-celebration";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { MomentReadouts } from "../_components/moment-readouts";
import { StepCard, StepDetail, StepHeader, StepTitle } from "../_components/step-card";
import { Steps } from "../_components/steps";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { useSkippedLessonsSentences } from "../plan/use-skipped-lessons-sentences";
import { ResultStory } from "../session/story/result-story";
import { getEarnedBeats } from "../session/story/story-beats";
import { TaskMainLink } from "../shell/task-frame";
import {
  type ChoiceQuestionAnswer,
  type ChoiceQuestionView,
  ChoiceQuestionsRun,
} from "./choice-questions-run";
import { ItemSetStimulus } from "./item-set-stimulus";
import { useTestOutAside, useTestOutRule } from "./test-out-aside";
import { UndoButton } from "./undo-button";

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

type GradedTestOut = NonNullable<TestOutOutcome>;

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

function useResultDetail({ outcome, undone }: { outcome: GradedTestOut; undone: boolean }) {
  const t = useExtracted();
  const { back } = useSkippedLessonsSentences();

  if (undone) {
    return back(outcome.skippedLessons);
  }

  if (!outcome.passed && outcome.skippedLessons === 0) {
    return t(
      "These lessons stay in your plan, and your answers help them start in the right place.",
    );
  }

  return t({
    description:
      'The learner passed this test. "It" is what the test covered: a chapter or a level.',
    message:
      "{lessons, plural, =0 {Your plan already skips it.} one {Your plan skips # lesson you already know.} other {Your plan skips # lessons you already know.}}",
    values: { lessons: outcome.skippedLessons },
  });
}

function useResultTitle(outcome: GradedTestOut) {
  const t = useExtracted();

  if (outcome.passed) {
    return t("You passed the test");
  }

  return outcome.answered < outcome.total ? t("Your answers are saved") : t("Your next lessons");
}

function ResultStep({ outcome, undone }: { outcome: GradedTestOut; undone: boolean }) {
  const detail = useResultDetail({ outcome, undone });
  const title = useResultTitle(outcome);
  const t = useExtracted();
  const { answered, correct, total } = outcome;
  const stopped = answered < total;

  return (
    <StepCard aria-live="polite" role="status">
      <StepHeader>
        <StepTitle>{undone ? detail : title}</StepTitle>
        {!undone && <StepDetail>{detail}</StepDetail>}
      </StepHeader>

      <MomentReadouts
        brainPower={0}
        className="w-full"
        facts={
          stopped
            ? [
                t("{answered, number} of {total, number} answered", { answered, total }),
                t("{correct, number} right", { correct }),
              ]
            : []
        }
        score={stopped ? null : { answered, correct }}
      >
        {total > 0 && (
          <Meter className="w-full">
            <MeterFill className="bg-success" share={(stopped ? answered : correct) / total} />
          </Meter>
        )}
      </MomentReadouts>
    </StepCard>
  );
}

function TestOutResult({
  buddy,
  closeHref,
  onUndo,
  outcome,
  undone = false,
}: {
  buddy?: LearnBuddy | null;
  closeHref: string;
  onUndo: (changeId: string) => Promise<boolean>;
  outcome: GradedTestOut;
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
      const done = await untilNavigation(onUndo(changeId)).catch(() => false);

      if (done === LEFT) {
        return;
      }

      setUndo(done ? "done" : "failed");
    });
  };

  // An undone test put the chapter back in the plan, so it isn't finished.
  const earned = getEarnedBeats({
    ceremony: outcome.ceremony,
    certificates: outcome.certificates,
    finishedChapter: undo === "done" ? null : outcome.finishedChapter,
    id: "test-out",
    missions: null,
    onboardingMissions: outcome.onboardingMissions,
    reached: outcome.reached,
  });

  const wayOn = <TaskMainLink href={closeHref}>{t("Continue")}</TaskMainLink>;

  return (
    <ResultStory
      buddy={buddy}
      earned={earned}
      exitHref={closeHref}
      goalId={outcome.finishedChapter?.goalId}
      wayOn={wayOn}
    >
      {(page) => (
        <Steps
          after={page.after}
          exitHref={closeHref}
          finalAction={page.next ?? wayOn}
          finalSecondAction={
            changeId &&
            undo !== "done" && (
              <UndoButton failed={undo === "failed"} onUndo={runUndo} pending={isPending} />
            )
          }
          hideBack
          items={[
            { content: <ResultStep outcome={outcome} undone={undo === "done"} />, id: "result" },
          ]}
          startAtEnd={page.startAtEnd}
        />
      )}
    </ResultStory>
  );
}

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

  const finish = () =>
    startTransition(async () => {
      const graded = await untilNavigation(onFinish()).catch(() => null);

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
        <TestOutResult
          buddy={buddy}
          closeHref={closeHref}
          onUndo={onUndo}
          outcome={shown}
          undone={!outcome && recorded?.undone}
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
