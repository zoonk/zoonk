"use client";

import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { Dices, Ear, Footprints, GitCompareArrows, Hand, type LucideIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { opensTitle } from "../_utils/badge-title";

export type ActivityBadgeKind =
  | "beforeAfter"
  | "earTraining"
  | "predictFirst"
  | "stepThrough"
  | "tapAlong";

const BADGE_ICONS: Record<ActivityBadgeKind, LucideIcon> = {
  beforeAfter: GitCompareArrows,
  earTraining: Ear,
  predictFirst: Dices,
  stepThrough: Footprints,
  tapAlong: Hand,
};

function useBadgeLabel(kind: ActivityBadgeKind): string {
  const t = useExtracted();

  const labels: Record<ActivityBadgeKind, string> = {
    beforeAfter: t("Before and after"),
    earTraining: t("Ear training"),
    predictFirst: t("Predict first"),
    stepThrough: t("Step through"),
    tapAlong: t("Tap along"),
  };

  return labels[kind];
}

/** Chips that say what a question asks for first: a screen that only explores asks for nothing. */
const ASKS_FIRST: ReadonlySet<ActivityBadgeKind> = new Set(["predictFirst"]);

export function isExploreBadge(kind: ActivityBadgeKind): boolean {
  return !ASKS_FIRST.has(kind);
}

/** `over` is the lines the chip sits over: a chip that only repeats how one of them opens is dropped. */
export function ActivityBadge({
  kind,
  over,
}: {
  kind: ActivityBadgeKind;
  over: readonly string[];
}) {
  const Icon = BADGE_ICONS[kind];
  const label = useBadgeLabel(kind);

  if (over.some((title) => opensTitle({ label, title }))) {
    return null;
  }

  return (
    <Eyebrow data-slot="activity-badge" icon={<Icon aria-hidden="true" />}>
      {label}
    </Eyebrow>
  );
}
