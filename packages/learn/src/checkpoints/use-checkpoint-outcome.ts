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

/** A phase's lost duel can be fought again from its own page; a set's short one isn't played twice. */
export function useRematch(): DuelRematch | null {
  const t = useExtracted();
  const { checkpoint, hrefs } = useCheckpointScreen();

  if (checkpoint.retry === "passed") {
    return { href: null, title: t("You won the rematch") };
  }

  return checkpoint.planItemId && checkpoint.kind !== "weekly"
    ? { href: hrefs.challenge(checkpoint.planItemId), title: t("Rematch") }
    : null;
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
