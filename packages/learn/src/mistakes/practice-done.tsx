"use client";

import { useExtracted } from "next-intl";
import { QuestionSecondAction } from "../_components/question-actions";
import { AnswersSaveError } from "../_components/save-error";
import { StepCard, StepHeader } from "../_components/step-card";
import { TaskActionBar, TaskActions, TaskBody } from "../_components/task-layout";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { useLearnAnalytics } from "../learn-context";
import { PendingMoment } from "../session/pending-moment";
import { SessionStory } from "../session/story/session-story";
import { Story } from "../session/story/story";
import { type StoryBeat, getShownBeats } from "../session/story/story-beats";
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

      <EndBar
        href={doneHref}
        label={
          dayBlock
            ? t({
                description:
                  "[button] Finishes an interaction, dismisses a screen, or returns from a result.",
                message: "Done",
              })
            : t("Back")
        }
      />
    </>
  );
}

export type PracticeAgain = { failed: boolean; loading: boolean; start: () => void };

/** A run whose finish didn't save still ends on what its own answers did, with nothing earned to tell. */
function toUnsavedDone(score: { answered: number; correct: number; fixed: number }): StoryBeat {
  return {
    brainPower: 0,
    correct: score.correct,
    id: "done:mistakes",
    kind: "done",
    mistakesFixed: score.fixed,
    netScore: null,
    seconds: null,
    taskKind: "practice",
    total: score.answered,
  };
}

/**
 * A finished practice of mistakes tells its story like any task: Done with the mistakes it fixed,
 * then what it earned. One of the day's stops ends on Up next, from the queue its finish carried.
 * Anywhere else the way forward leads on the last screen: Done back where the run came from, with
 * Practice again beside it only while it can still fix something today.
 */
export function PracticeDone({
  again,
  backHref,
  buddy,
  dayBlock,
  doneHref,
  score,
  summary,
}: {
  again: PracticeAgain | null;
  backHref: string;
  buddy?: LearnBuddy | null;
  dayBlock: boolean;
  doneHref: string;
  /** The run's own answers, for a finish that didn't save. */
  score: { answered: number; correct: number; fixed: number };
  summary: MistakePracticeSummary | null;
}) {
  const t = useExtracted();
  const { track } = useLearnAnalytics();

  const beats = summary ? getShownBeats(summary.story.beats) : [toUnsavedDone(score)];

  if (summary?.queue) {
    return (
      <SessionStory
        beats={beats}
        buddy={buddy ?? null}
        exitHref={backHref}
        lastActions={
          <TaskMainLink data-slot="question-main-action" href={doneHref}>
            {t("Continue")}
          </TaskMainLink>
        }
        moment={summary.queue}
      />
    );
  }

  return (
    <Story
      beats={beats}
      exitHref={backHref}
      facts={{ buddy: buddy ?? null, goalId: null, testedOut: false }}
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
            {dayBlock
              ? t("Continue")
              : t({
                  description:
                    "[button] Finishes an interaction, dismisses a screen, or returns from a result.",
                  message: "Done",
                })}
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
