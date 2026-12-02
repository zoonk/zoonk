"use client";

import { type Reached } from "@zoonk/core/sessions/reached";
import { useExtracted } from "next-intl";
import { QuestionSecondAction } from "../_components/question-actions";
import { AnswersSaveError } from "../_components/save-error";
import { StepCard, StepHeader } from "../_components/step-card";
import { TaskActionBar, TaskActions, TaskBody } from "../_components/task-layout";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { useLearnAnalytics } from "../learn-context";
import { PendingMoment } from "../session/pending-moment";
import { Story } from "../session/story/story";
import { getStoryBeats } from "../session/story/story-beats";
import { TaskMainLink } from "../shell/task-frame";
import { type MistakePracticeSummary } from "./mistake-practice-state";

function EndBar({ href, label }: { href: string; label: string }) {
  return (
    <TaskActionBar>
      <TaskActions>
        <TaskMainLink href={href}>{label}</TaskMainLink>
      </TaskActions>
    </TaskActionBar>
  );
}

/** A day's block whose mistakes were fixed elsewhere: nothing went wrong, and the day goes on. */
export function NothingToPractice({ dayBlock, doneHref }: { dayBlock: boolean; doneHref: string }) {
  const t = useExtracted();

  return (
    <>
      <TaskBody>
        <StepCard role="status">
          <StepHeader>
            <h2 className="text-title">
              {dayBlock
                ? t({
                    description:
                      "Title when a day's practice of mistakes opens and every one of its mistakes was already fixed elsewhere.",
                    message: "Already fixed",
                  })
                : t("Nothing to practice")}
            </h2>
          </StepHeader>
        </StepCard>
      </TaskBody>

      <EndBar href={doneHref} label={dayBlock ? t("Done") : t("Back")} />
    </>
  );
}

export type PracticeAgain = { failed: boolean; loading: boolean; start: () => void };

/**
 * A finished practice of mistakes tells its story like any task: Done with the mistakes it fixed,
 * then what it earned. The way forward leads on the last screen: Done back where the run came
 * from, or Continue into a day's next stop. Practicing again is the second action, only while it
 * can still fix something today.
 */
export function PracticeDone({
  again,
  backHref,
  buddy,
  dayBlock,
  doneHref,
  reached,
  score,
  summary,
}: {
  again: PracticeAgain | null;
  backHref: string;
  buddy?: LearnBuddy | null;
  dayBlock: boolean;
  doneHref: string;
  reached: Reached;
  /** The run's own answers: a same-day repeat batch earns nothing new but still scored. */
  score: { answered: number; correct: number; fixed: number };
  summary: MistakePracticeSummary | null;
}) {
  const t = useExtracted();
  const { track } = useLearnAnalytics();

  const beats = getStoryBeats({
    legacy: {
      brainPower: summary?.brainPower ?? 0,
      ceremony: summary?.ceremony ?? null,
      certificates: summary?.certificates ?? [],
      correct: score.correct,
      finishedChapter: null,
      id: "mistakes",
      missions: summary?.missionMoment ?? null,
      mistakesFixed: score.fixed,
      netScore: null,
      reached,
      seconds: summary?.seconds ?? null,
      taskKind: "practice",
      total: score.answered,
    },
    story: undefined,
  });

  return (
    <Story
      beats={beats}
      exitHref={backHref}
      facts={{
        buddy: buddy ?? null,
        certificates: summary?.certificates ?? [],
        goalId: null,
        testedOut: false,
      }}
      lastActions={
        <>
          {again && (
            <QuestionSecondAction busy={again.loading} onClick={again.start}>
              {t({
                description:
                  "Beside Done at the end of a practice of mistakes: starts another round right away.",
                message: "Practice again",
              })}
            </QuestionSecondAction>
          )}

          <TaskMainLink data-slot="question-main-action" href={doneHref}>
            {dayBlock ? t("Continue") : t("Done")}
          </TaskMainLink>
        </>
      }
      lastNote={again?.failed && <AnswersSaveError failures={1} />}
      live
      track={track}
    />
  );
}

export function PracticeSaving() {
  const t = useExtracted();

  return <PendingMoment action={t("Back")} />;
}
