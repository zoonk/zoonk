"use client";

import { CommandPalette } from "@/app/[lang]/(app)/(catalog)/_components/command-palette";
import {
  type LearnerPalette,
  UNREAD_LEARNER_PALETTE,
} from "@/app/[lang]/(app)/(catalog)/_components/command-palette-learner-groups";
import { switchGoal } from "@/app/[lang]/(app)/(learn)/_components/switch-goal";
import { InheritedLearnMessages } from "@/i18n/learn-messages/learn-messages";
import { useListedPlaces } from "@/lib/saved-lessons/saved-lessons-place";
import {
  type LearnerSummary,
  type LearnerSummaryPlaces,
} from "@zoonk/core/learner/summary/learner-summary-contract";
import { hasSessionHint } from "@zoonk/learner-web/lib/learner/session-hint";
import { useLearnerSummary } from "@zoonk/learner-web/lib/learner/use-learner-summary";
import { Suspense } from "react";

function toLearnerPalette(summary: LearnerSummary, places: LearnerSummaryPlaces): LearnerPalette {
  const active = summary.goals.find((goal) => goal.isActive);

  return {
    activeGoalId: summary.activeGoalId,
    buddy: summary.buddy,
    canAskBuddy: Boolean(active && active.kind !== "explain"),
    explanations: summary.goals
      .filter((goal) => goal.kind === "explain")
      .toReversed()
      .map(({ id, title }) => ({ id, title })),
    goals: summary.goals
      .filter((goal) => goal.kind !== "explain")
      .map(({ id, kind, title, displayName }) => ({ displayName, id, kind, title })),
    next: summary.next,
    onSwitchGoal: switchGoal,
    places,
    userId: summary.identity.userId,
  };
}

function ReadyCommandPalette({ summary }: { summary: LearnerSummary }) {
  const places = useListedPlaces(summary.places);

  return (
    <CommandPalette
      isLoggedIn={!summary.identity.isAnonymous}
      learner={toLearnerPalette(summary, places)}
    />
  );
}

function Palette() {
  const learner = useLearnerSummary();

  if (learner.status === "ready") {
    return <ReadyCommandPalette summary={learner.summary} />;
  }

  if (learner.status !== "visitor" && hasSessionHint()) {
    return <CommandPalette isLoggedIn={false} learner={UNREAD_LEARNER_PALETTE} />;
  }

  return <CommandPalette isLoggedIn={false} />;
}

export default function AppCommandPaletteDialog() {
  return (
    <Suspense fallback={null}>
      <InheritedLearnMessages>
        <Palette />
      </InheritedLearnMessages>
    </Suspense>
  );
}
