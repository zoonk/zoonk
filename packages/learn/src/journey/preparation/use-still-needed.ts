"use client";

import { type PathProgressView } from "@zoonk/core/view-models/progress/get-progress-view";
import { useExtracted } from "next-intl";
import { type LearnKind } from "../../_components/kind-tile";
import { type Preparation } from "./use-preparation-parts";

const MAX_SHOWN = 2;

export type StillNeededItem = {
  count: number | null;
  done: boolean;
  key: "memory" | "skills" | "test";
  kind: LearnKind;
  label: string;
};

function useSkillsItem(stillNeeded: PathProgressView["stillNeeded"]): StillNeededItem {
  const t = useExtracted();

  return {
    count: null,
    done: stillNeeded.left === 0,
    key: "skills",
    kind: "lesson",
    label:
      stillNeeded.rule === "examWeighted"
        ? t("Study the topics that count most")
        : t("Keep going with your lessons"),
  };
}

function useMemoryItem(preparation: Preparation): StillNeededItem {
  const t = useExtracted();
  const { fading } = preparation.skills;

  return {
    count: fading,
    done: fading === 0,
    key: "memory",
    kind: "review",
    label: t("Review what you’re starting to forget"),
  };
}

function useTestItem(preparation: Preparation): StillNeededItem {
  const t = useExtracted();
  const { mocks } = preparation.components;

  const kinds = {
    fullReviews: "practice",
    mockExams: "mock",
    weeklyChallenges: "challenge",
  } as const;

  return {
    count: null,
    done: mocks.taken > 0,
    key: "test",
    kind: kinds[mocks.kind],
    label: {
      fullReviews: t("Review every topic once"),
      mockExams: t("Take your first mock exam"),
      weeklyChallenges: t("Face the Trickster"),
    }[mocks.kind],
  };
}

export function useStillNeeded({
  preparation,
  stillNeeded,
}: {
  preparation: Preparation;
  stillNeeded: PathProgressView["stillNeeded"];
}): StillNeededItem[] {
  const items = [useSkillsItem(stillNeeded), useMemoryItem(preparation), useTestItem(preparation)];

  return items.filter((item) => !item.done).slice(0, MAX_SHOWN);
}
