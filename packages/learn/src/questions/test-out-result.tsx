"use client";

import { Meter, MeterFill } from "@zoonk/ui/components/meter";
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
import { type GradedTestOut } from "./test-out-run";
import { UndoButton } from "./undo-button";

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

export function TestOutResult({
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
