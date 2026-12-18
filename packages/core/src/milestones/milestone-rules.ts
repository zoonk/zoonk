import { type BuddyGlasses, type MilestoneKind } from "@zoonk/db";
import { BELT_COLORS_ORDER, type BeltColor, calculateBeltLevel } from "@zoonk/utils/belt-level";
import { getBuddyStage } from "@zoonk/utils/buddy";

/** Counts stop at what their glasses need; never treat them as exact lifetime totals. */
export type MilestoneCounts = {
  capsulesOpened: number;
  daysStudied: number;
  /** A goal's last stage ended: won in a fight, or completed in a language, which has none. */
  finalStages: number;
  stages: number;
};

type EarnedGlasses = Exclude<BuddyGlasses, "round">;

const GLASSES_RULES = [
  { glasses: "star", metric: "stages", target: 1 },
  { glasses: "aviator", metric: "stages", target: 5 },
  { glasses: "catEye", metric: "daysStudied", target: 7 },
  { glasses: "retro", metric: "capsulesOpened", target: 50 },
  { glasses: "monocle", metric: "finalStages", target: 1 },
] as const satisfies readonly {
  glasses: EarnedGlasses;
  metric: keyof MilestoneCounts;
  target: number;
}[];

export const GLASSES_TARGETS = {
  capsulesOpened: 50,
  daysStudied: 7,
  finalStages: 1,
  stages: 5,
} as const satisfies Readonly<Record<keyof MilestoneCounts, number>>;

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
    ...GLASSES_RULES.map(({ glasses, metric, target }) => {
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
  return GLASSES_RULES.filter(({ metric, target }) => counts[metric] >= target).map(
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
