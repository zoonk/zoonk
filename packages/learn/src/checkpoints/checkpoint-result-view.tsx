"use client";

import { type StudyBlockCompletionView } from "@zoonk/core/sessions/completion-contract";
import { useExtracted } from "next-intl";
import { MomentReadouts } from "../_components/moment-readouts";
import { StepCard, StepHeader, StepTitle } from "../_components/step-card";
import { Steps } from "../_components/steps";
import { useTaskAsideShown } from "../_components/task-header";
import { useLearnAnalytics } from "../learn-context";
import { ResultStory } from "../session/story/result-story";
import { SessionStory } from "../session/story/session-story";
import { Story } from "../session/story/story";
import { type StoryBeat, getBlockStoryBeats } from "../session/story/story-beats";
import { TaskMainLink } from "../shell/task-frame";
import { useCheckpointScreen } from "./checkpoint-context";
import { NoVerdictStep } from "./checkpoint-empty";
import { getDuelResultBeats } from "./checkpoint-result";
import {
  CheckpointReviewDrawer,
  CheckpointReviewSection,
  useReviewedAnswers,
} from "./checkpoint-review";
import { type DuelShowdownFacts } from "./duel-showdown";
import {
  useCheckpointOutcome,
  useEarnedBrainPower,
  useIsWon,
  useRematch,
} from "./use-checkpoint-outcome";
import { useIsDuel } from "./use-duel-count";

/** The page says what Done would, so what the questions earned starts after it. */
function getEarned(completion: StudyBlockCompletionView): StoryBeat[] {
  return getBlockStoryBeats({ result: completion, taskKind: "checkpoint" }).filter(
    (beat) => beat.kind !== "done",
  );
}

function ContinueLink() {
  const t = useExtracted();
  const { hrefs } = useCheckpointScreen();

  return <TaskMainLink href={hrefs.continue}>{t("Continue")}</TaskMainLink>;
}

function PlainScore() {
  const outcome = useCheckpointOutcome();
  const brainPower = useEarnedBrainPower();

  return (
    outcome && (
      <MomentReadouts
        brainPower={brainPower}
        className="pt-3"
        score={{ answered: outcome.total, correct: outcome.correct }}
      />
    )
  );
}

/**
 * A set of questions with no duel ends on its score, then what it earned and the day's next stop;
 * one whose questions were removed has no verdict.
 */
function PlainResult() {
  const t = useExtracted();
  const { buddy, duel, hrefs } = useCheckpointScreen();
  const { completion } = duel.state;
  const outcome = useCheckpointOutcome();
  const reviewed = useReviewedAnswers();
  // The answers sit under the outcome where the aside shows, and in a sheet on a phone. Only a
  // challenge just finished has them, so this never changes what the server drew.
  const docked = useTaskAsideShown();
  const hasReview = reviewed.length > 0;

  const wayOn = <ContinueLink />;

  return (
    <ResultStory
      buddy={buddy}
      earned={completion ? getEarned(completion) : []}
      exitHref={hrefs.exit}
      moment={completion ?? undefined}
      openingSound={completion !== null}
      wayOn={wayOn}
    >
      {(page) => (
        <Steps
          after={page.after}
          exitHref={hrefs.exit}
          finalAction={page.next ?? wayOn}
          finalSecondAction={hasReview && !docked ? <CheckpointReviewDrawer /> : null}
          items={[
            {
              content: outcome ? (
                <StepCard className="gap-6">
                  <StepHeader>
                    <StepTitle>{t("Challenge done")}</StepTitle>
                    <PlainScore />
                  </StepHeader>
                  {hasReview && docked && <CheckpointReviewSection />}
                </StepCard>
              ) : (
                <NoVerdictStep />
              ),
              id: "outcome",
            },
          ]}
          startAtEnd={page.startAtEnd}
        />
      )}
    </ResultStory>
  );
}

function useShowdownFacts(): DuelShowdownFacts | null {
  const { checkpoint } = useCheckpointScreen();
  const outcome = useCheckpointOutcome();
  const won = useIsWon();
  const brainPower = useEarnedBrainPower();
  const rematch = useRematch();

  return (
    outcome && {
      answered: outcome.total,
      badge: won && checkpoint.reward.badge,
      brainPower,
      correct: outcome.correct,
      outcome: won ? "won" : "lost",
      passMark: checkpoint.passMark,
      prizeBrainPower: checkpoint.result?.prizeBrainPower,
      rematch: won ? null : rematch,
      wins: checkpoint.result?.wins,
    }
  );
}

function DuelReview() {
  return useReviewedAnswers().length > 0 ? <CheckpointReviewDrawer /> : null;
}

function renderReview(beat: StoryBeat) {
  return beat.kind === "duelOutcome" || beat.kind === "done" ? <DuelReview /> : null;
}

function DuelResult({ facts }: { facts: DuelShowdownFacts }) {
  const { buddy, checkpoint, duel, hrefs } = useCheckpointScreen();
  const { track } = useLearnAnalytics();
  const { completion } = duel.state;
  const rematch = facts.rematch;
  const beats = getDuelResultBeats({ blockId: checkpoint.blockId, completion, facts });

  if (!completion) {
    return (
      <Story
        beats={beats}
        exitHref={hrefs.exit}
        facts={{ buddy: buddy ?? null, goalId: null, rematch, testedOut: false }}
        lastActions={<ContinueLink />}
        live={false}
        track={track}
      />
    );
  }

  return (
    <SessionStory
      beats={beats}
      buddy={buddy ?? null}
      exitHref={hrefs.exit}
      lastActions={<ContinueLink />}
      moment={completion}
      rematch={rematch}
      secondAction={renderReview}
    />
  );
}

export function CheckpointResultView() {
  const isDuel = useIsDuel();
  const facts = useShowdownFacts();

  return isDuel && facts ? <DuelResult facts={facts} /> : <PlainResult />;
}
