"use client";

import { useExtracted } from "next-intl";
import { useCheckpointScreen } from "./checkpoint-context";
import { getEarnedBrainPower } from "./checkpoint-result";
import { type DuelRematch } from "./duel-showdown";
import { useIsDuel } from "./use-duel-count";

type Outcome = { correct: number; passed: boolean; total: number };

export function useCheckpointOutcome(): Outcome | null {
  const { checkpoint, duel } = useCheckpointScreen();
  const fresh = duel.state.completion?.checkpoint;

  return fresh
    ? { correct: fresh.correct, passed: fresh.passed, total: fresh.total }
    : checkpoint.result;
}

/** A set of questions with no duel is finished, never lost. */
export function useIsWon(): boolean {
  const isDuel = useIsDuel();
  const outcome = useCheckpointOutcome();

  return outcome !== null && (!isDuel || outcome.passed);
}

/**
 * When a lost duel can be fought again. One just lost has no saved answer yet: the week's fight
 * comes back the same week, a phase's the next day. The short lessons on what the learner missed
 * come first.
 */
export function useRematch(): DuelRematch | null {
  const t = useExtracted();
  const { checkpoint, duel } = useCheckpointScreen();
  const lessons = duel.state.reinforcementLessons;
  const weekly = checkpoint.kind === "weekly";
  const fresh = weekly ? "open" : "tomorrow";
  const retry = duel.state.completion ? fresh : checkpoint.retry;

  if (retry === "passed") {
    return { passed: true, title: t("You won the rematch") };
  }

  if (!retry) {
    return null;
  }

  if (retry === "tomorrow") {
    return {
      passed: false,
      title: t(
        "{lessons, plural, =0 {Rematch tomorrow} one {Rematch tomorrow, after # short lesson} other {Rematch tomorrow, after # short lessons}}",
        { lessons },
      ),
    };
  }

  return {
    passed: false,
    title: weekly
      ? t(
          "{lessons, plural, =0 {Rematch this week} one {Rematch this week, after # short lesson} other {Rematch this week, after # short lessons}}",
          { lessons },
        )
      : t(
          "{lessons, plural, =0 {Rematch next time you study} one {Rematch next time you study, after # short lesson} other {Rematch next time you study, after # short lessons}}",
          { lessons },
        ),
  };
}

export function useEarnedBrainPower(): number {
  const { checkpoint, duel } = useCheckpointScreen();
  const won = useIsWon();

  return getEarnedBrainPower({
    completion: duel.state.completion,
    savedBrainPower: checkpoint.reward.brainPower,
    won,
  });
}
