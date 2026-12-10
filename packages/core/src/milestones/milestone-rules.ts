import { type BuddyGlasses, type MilestoneKind } from "@zoonk/db";
import { BELT_COLORS_ORDER, type BeltColor, calculateBeltLevel } from "@zoonk/utils/belt-level";
import { getBuddyStage } from "@zoonk/utils/buddy";

/** Saturated at GLASSES_TARGETS; never treat these as exact lifetime totals. */
export type MilestoneCounts = {
  bigChallenges: number;
  bossesWon: number;
  capsulesOpened: number;
  daysStudied: number;
  finalBossesWon: number;
};

type EarnedGlasses = Exclude<BuddyGlasses, "round">;

export const GLASSES_TARGETS = {
  bigChallenges: 1,
  bossesWon: 1,
  capsulesOpened: 50,
  daysStudied: 7,
  finalBossesWon: 1,
} as const satisfies Readonly<Record<keyof MilestoneCounts, number>>;

const GLASSES_RULES: readonly { glasses: EarnedGlasses; metric: keyof MilestoneCounts }[] = [
  { glasses: "star", metric: "bossesWon" },
  { glasses: "aviator", metric: "bigChallenges" },
  { glasses: "catEye", metric: "daysStudied" },
  { glasses: "retro", metric: "capsulesOpened" },
  { glasses: "monocle", metric: "finalBossesWon" },
];

export type GlassesProgress = {
  current: number;
  earned: boolean;
  glasses: BuddyGlasses;
  target: number;
};

export function getGlassesProgress(
  counts: MilestoneCounts,
  owned: readonly BuddyGlasses[],
): GlassesProgress[] {
  return [
    { current: 0, earned: true, glasses: "round", target: 0 },
    ...GLASSES_RULES.map(({ glasses, metric }) => {
      const target = GLASSES_TARGETS[metric];
      const earned = owned.includes(glasses);
      const current = target > 1 ? Math.min(counts[metric], target) : Number(earned);

      return { current, earned, glasses, target };
    }),
    ...owned
      .filter(
        (glasses) => glasses !== "round" && !GLASSES_RULES.some((rule) => rule.glasses === glasses),
      )
      .map((glasses) => ({ current: 1, earned: true, glasses, target: 1 })),
  ];
}

export type MilestoneAward = { kind: MilestoneKind; key: string };

export function getEarnedGlasses(counts: MilestoneCounts): MilestoneAward[] {
  return GLASSES_RULES.filter(({ metric }) => counts[metric] >= GLASSES_TARGETS[metric]).map(
    ({ glasses }) => ({ key: glasses, kind: "glasses" }),
  );
}

export type TrophyTier = "bronze" | "silver" | "gold";

export type Trophy = { count: number; tier: TrophyTier; nextAt: number | null };

/** The wins each rim needs, in order: the trophy's ladder. */
export const TROPHY_TIERS: readonly { at: number; tier: TrophyTier }[] = [
  { at: 1, tier: "bronze" },
  { at: 5, tier: "silver" },
  { at: 25, tier: "gold" },
];

export function getTrophy(count: number): Trophy | null {
  const reached = TROPHY_TIERS.findLast(({ at }) => count >= at);

  if (!reached) {
    return null;
  }

  const next = TROPHY_TIERS.find(({ at }) => count < at);
  return { count, nextAt: next?.at ?? null, tier: reached.tier };
}

/** Counts only crossings in this interval, never retroactive ceremonies for an existing balance. */
export function getCrossedMilestones({
  after,
  before,
}: {
  after: number;
  before: number;
}): MilestoneAward[] {
  const from = BELT_COLORS_ORDER.indexOf(calculateBeltLevel(before).color);
  const to = BELT_COLORS_ORDER.indexOf(calculateBeltLevel(after).color);
  const crossed: BeltColor[] = BELT_COLORS_ORDER.slice(from + 1, to + 1);

  return crossed.flatMap((color, index) => {
    const previous = BELT_COLORS_ORDER[from + index] ?? color;
    const stage = getBuddyStage(color);
    const grew = stage !== getBuddyStage(previous);
    const belt: MilestoneAward = { key: color, kind: "belt" };

    return grew ? [belt, { key: stage, kind: "buddyStage" }] : [belt];
  });
}

export const CHALLENGE_WIN_PREFIX = "trapHunter:";

export function getTrapHunterBadge(planItemId: string): MilestoneAward {
  return { key: `${CHALLENGE_WIN_PREFIX}${planItemId}`, kind: "badge" };
}

const CEREMONY_PRIORITY: Readonly<Record<MilestoneKind, number>> = {
  badge: 3,
  belt: 1,
  buddyStage: 0,
  glasses: 2,
};

/** Returns at most one unshown milestone, newest first among equal priorities. */
export function pickCeremony<
  TMilestone extends { earnedAt: Date; kind: MilestoneKind; shownAt: Date | null },
>(milestones: readonly TMilestone[]): TMilestone | null {
  return (
    milestones
      .filter((milestone) => milestone.kind !== "badge" && milestone.shownAt === null)
      .toSorted(
        (a, b) =>
          CEREMONY_PRIORITY[a.kind] - CEREMONY_PRIORITY[b.kind] ||
          b.earnedAt.getTime() - a.earnedAt.getTime(),
      )[0] ?? null
  );
}
