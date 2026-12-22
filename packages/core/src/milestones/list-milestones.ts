import "server-only";
import { BuddyGlasses, type Milestone, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { readEntitlementViewer } from "../entitlements/_utils/entitlement-viewer";
import { markLearnerChanged } from "../learner/_utils/mark-learner-changed";
import { readAdmittedActiveGoal, readLearningProfile } from "../learner/facts/learning-profile";
import { resolveProfileBuddy } from "../profile/default-buddy";
import { getLearnerSession } from "../users/get-session";
import { countChallengeWins } from "./_utils/challenge-wins";
import { loadCollectionOffers } from "./_utils/collection-offers";
import { listAvailableGlasses } from "./_utils/owned-glasses";
import { loadMilestoneCounts } from "./award-milestones";
import { type CollectionGlasses } from "./collection-contract";
import { getNextGlasses } from "./collection-next";
import { loadCeremony } from "./load-ceremony";
import { type Trophy, getGlassesProgress, getTrophy } from "./milestone-rules";

type MilestoneList = {
  ceremony: Milestone | null;
  glasses: CollectionGlasses[];
  next: BuddyGlasses | null;
  trophy: Trophy | null;
  worn: BuddyGlasses;
};

export type MilestoneListResult =
  | { milestones: MilestoneList; status: "ready" }
  | { status: "unauthorized" };

export async function listCurrentUserMilestones(): Promise<MilestoneListResult> {
  "use cache: private";

  const viewer = await readEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const { tier, userId } = viewer;

  const [goal, profile, owned, counts, ceremony, wins] = await Promise.all([
    readAdmittedActiveGoal(userId),
    readLearningProfile(userId),
    listAvailableGlasses(userId),
    loadMilestoneCounts(userId),
    loadCeremony(userId),
    countChallengeWins(userId),
  ]);

  const offers = await loadCollectionOffers({ goal, owned, tier, userId });
  const progress = getGlassesProgress(counts, owned);
  const actionable = new Set(Object.values(BuddyGlasses).filter((key) => offers[key]?.actionable));

  const glasses = Object.values(BuddyGlasses).flatMap((key): CollectionGlasses[] => {
    const earned = owned.includes(key);
    const offer = offers[key];

    if (!earned && !offer) {
      return [];
    }

    const meter =
      key === "catEye" || key === "retro" ? progress.find((item) => item.glasses === key) : null;

    return [
      {
        ...(meter && { current: meter.current, target: meter.target }),
        glasses: key,
        ...(!earned && offer?.opens && { opens: offer.opens }),
        owned: earned,
      },
    ];
  });

  return {
    milestones: {
      ceremony,
      glasses,
      next: getNextGlasses({ actionable, glasses }),
      trophy: getTrophy(wins),
      worn: resolveProfileBuddy(profile).glasses,
    },
    status: "ready",
  };
}

export type MilestoneShownResult =
  | { milestone: Milestone; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

/** Replays preserve the first shown time. Do not invalidate from this Server Action: rerendering would dismiss the active ceremony. */
export async function markMilestoneShown(milestoneId: string): Promise<MilestoneShownResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (!isUuid(milestoneId)) {
    return { status: "notFound" };
  }

  const userId = session.user.id;

  await prisma.$transaction(async (tx) => {
    await markLearnerChanged(tx, { userId });

    await tx.milestone.updateMany({
      data: { shownAt: new Date() },
      where: { id: milestoneId, shownAt: null, userId },
    });
  });

  const milestone = await prisma.milestone.findFirst({ where: { id: milestoneId, userId } });

  return milestone ? { milestone, status: "ready" } : { status: "notFound" };
}
