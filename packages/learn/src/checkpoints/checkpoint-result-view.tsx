"use client";

import { type StudyBlockCompletionView } from "@zoonk/core/sessions/completion-contract";
import { CelebrationScope } from "@zoonk/ui/hooks/use-celebration";
import { playSound } from "@zoonk/ui/lib/sounds";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { MomentReadouts } from "../_components/moment-readouts";
import { QuestionActions, QuestionBack, QuestionMainAction } from "../_components/question-actions";
import { Stage } from "../_components/stage";
import { StepCard, StepHeader, StepTitle } from "../_components/step-card";
import { Steps } from "../_components/steps";
import { useTaskAsideShown } from "../_components/task-header";
import { TaskActionBar } from "../_components/task-layout";
import { SCREEN_STEADY_MS, useSteady } from "../_utils/use-steady";
import { DayMoment } from "../session/day-moment";
import { getCeremonyMoment } from "../session/moment-ceremony";
import { pickDayMoment } from "../session/pick-day-moment";
import { TaskMainLink } from "../shell/task-frame";
import { useCheckpointScreen } from "./checkpoint-context";
import { NoVerdictStep } from "./checkpoint-empty";
import { CheckpointFrame } from "./checkpoint-frame";
import {
  CheckpointReviewDrawer,
  CheckpointReviewSection,
  useReviewedAnswers,
} from "./checkpoint-review";
import { getEndingBeat } from "./duel-ending";
import { DuelShowdown, type DuelShowdownFacts } from "./duel-showdown";
import {
  useCheckpointOutcome,
  useEarnedBrainPower,
  useIsWon,
  useRematch,
} from "./use-checkpoint-outcome";
import { useIsDuel } from "./use-duel-count";

function getDayMomentFacts(completion: StudyBlockCompletionView) {
  return {
    ceremony: completion.ceremony,
    missionMoment: {
      completed: completion.completedMissions,
      fullMeal: completion.fullMeal,
      missions: completion.missions,
    },
    reached: completion.reached,
  };
}

function EarnedMoment() {
  const { buddy, duel } = useCheckpointScreen();
  const { completion } = duel.state;

  return completion ? <DayMoment buddy={buddy} {...getDayMomentFacts(completion)} /> : null;
}

function useEarnedCeremony() {
  const { duel, renderCeremony } = useCheckpointScreen();
  return getCeremonyMoment({ moments: duel.state.completion ?? null, render: renderCeremony });
}

function ContinueLink() {
  const t = useExtracted();
  const { hrefs } = useCheckpointScreen();

  return (
    <TaskMainLink href={hrefs.continue} steadyMs={SCREEN_STEADY_MS}>
      {t("Continue")}
    </TaskMainLink>
  );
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

/** A set of questions with no duel ends as any task does; one whose questions were removed has no verdict. */
function PlainResult() {
  const t = useExtracted();
  const { hrefs } = useCheckpointScreen();
  const outcome = useCheckpointOutcome();
  const reviewed = useReviewedAnswers();
  // The answers sit under the outcome where the aside shows, and in a sheet on a phone. Only a
  // challenge just finished has them, so this never changes what the server drew.
  const docked = useTaskAsideShown();
  const hasReview = reviewed.length > 0;

  return (
    <Steps
      exitHref={hrefs.exit}
      finalAction={<ContinueLink />}
      items={[
        {
          action: hasReview && !docked ? <CheckpointReviewDrawer /> : null,
          content: outcome ? (
            <StepCard className="gap-6">
              <StepHeader>
                <StepTitle>{t("Challenge done")}</StepTitle>
                <PlainScore />
              </StepHeader>
              <EarnedMoment />
              {hasReview && docked && <CheckpointReviewSection />}
            </StepCard>
          ) : (
            <NoVerdictStep />
          ),
          id: "outcome",
          moment: useEarnedCeremony(),
        },
      ]}
    />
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
      rematch: won ? null : rematch,
    }
  );
}

/** The ending's sound plays once, for the Continue that opened it. */
function useEndingSound({ live, won }: { live: boolean; won: boolean }) {
  const { soundsEnabled } = useCheckpointScreen();
  const played = useRef(false);

  useEffect(() => {
    if (live && !played.current) {
      played.current = true;
      playSound(getEndingBeat(won).sound, { silent: !soundsEnabled });
    }
  }, [live, soundsEnabled, won]);
}

function hasEarnedMore(completion: StudyBlockCompletionView | null): boolean {
  return (
    completion !== null &&
    (completion.ceremony !== null ||
      completion.certificates.length > 0 ||
      pickDayMoment(getDayMomentFacts(completion)) !== null)
  );
}

/** What the duel's block earned besides its ending: the day's missions, a level, a new belt. */
function EarnedScreen({ title }: { title: string }) {
  const { hrefs } = useCheckpointScreen();

  return (
    <Steps
      exitHref={hrefs.exit}
      finalAction={<ContinueLink />}
      items={[
        {
          content: (
            <StepCard className="gap-6">
              <StepHeader>
                <StepTitle>{title}</StepTitle>
              </StepHeader>
              <EarnedMoment />
            </StepCard>
          ),
          id: "earned",
          moment: useEarnedCeremony(),
        },
      ]}
    />
  );
}

/**
 * A duel ends on the Trickster's own screen. It plays once, for the learner who just finished it;
 * a result opened again is still and silent.
 */
function DuelResult({ facts }: { facts: DuelShowdownFacts }) {
  const t = useExtracted();
  const { buddy, duel } = useCheckpointScreen();
  const { completion } = duel.state;
  const live = completion !== null;
  const won = facts.outcome === "won";
  const more = hasEarnedMore(completion);
  const [earnedOpen, setEarnedOpen] = useState(false);
  const hasReview = useReviewedAnswers().length > 0;
  const isSteady = useSteady(SCREEN_STEADY_MS);
  useEndingSound({ live, won });

  if (earnedOpen) {
    return <EarnedScreen title={won ? t("You beat the Trickster!") : t("Not this time")} />;
  }

  return (
    <CheckpointFrame
      bar={
        <TaskActionBar>
          <QuestionActions>
            <QuestionBack disabled />
            {hasReview && <CheckpointReviewDrawer />}
            {more ? (
              <QuestionMainAction action="continue" onPress={() => setEarnedOpen(isSteady())} />
            ) : (
              <ContinueLink />
            )}
          </QuestionActions>
        </TaskActionBar>
      }
      fit="always"
    >
      <CelebrationScope play={live}>
        <Stage data-duel={facts.outcome}>
          <DuelShowdown arrives={live} buddy={buddy ?? null} facts={facts} />
        </Stage>
      </CelebrationScope>
    </CheckpointFrame>
  );
}

export function CheckpointResultView() {
  const isDuel = useIsDuel();
  const facts = useShowdownFacts();

  return isDuel && facts ? <DuelResult facts={facts} /> : <PlainResult />;
}
