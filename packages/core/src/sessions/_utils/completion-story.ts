import "server-only";
import { type Milestone, type TransactionClient, prisma } from "@zoonk/db";
import { type BrainPowerReward } from "../../milestones/milestone-reward";
import {
  type MilestoneAward,
  getCrossedMilestones,
  getTrapHunterBadge,
  pickCeremony,
} from "../../milestones/milestone-rules";
import { readBlockPayload } from "../block-payload";
import { type CompletionStory, type StoryBeat } from "../completion-story-contract";
import { type Mission } from "../missions";
import { type MissionKind } from "../missions/catalog";
import { getReached } from "../reached";
import { type StoryFacts } from "../story-facts";
import { readFullMealReward } from "./session-snapshot";

const AWARD_AND_CHAPTER = ["milestone", "certificate", "chapter"] as const;

type MilestoneBeat = Extract<StoryBeat, { kind: "milestone" }>;
type CertificateBeat = Extract<StoryBeat, { kind: "certificate" }>;

type MissionFacts = {
  bonus: { amount: number; paid: boolean };
  completed: MissionKind[];
  offered: Mission[];
};

function milestoneBeat({ id, key, kind }: Milestone): MilestoneBeat | null {
  return kind === "badge"
    ? null
    : { id: `milestone:${id}`, key, kind: "milestone", milestoneId: id, milestoneKind: kind };
}

function certificateBeat(code: string): CertificateBeat {
  return { code, id: `certificate:${code}`, kind: "certificate" };
}

function loadEarnedAwards(
  tx: TransactionClient,
  { awards, codes, userId }: { awards: MilestoneAward[]; codes?: string[]; userId: string },
) {
  return Promise.all([
    awards.length > 0
      ? tx.milestone.findMany({
          orderBy: [{ earnedAt: "desc" }, { id: "asc" }],
          where: { OR: awards, userId },
        })
      : [],
    codes && codes.length > 0
      ? tx.certificate.findMany({
          orderBy: [{ createdAt: "asc" }, { code: "asc" }],
          select: { code: true },
          where: { code: { in: codes }, userId },
        })
      : [],
  ]);
}

function getEarnedMilestoneKeys(
  rewards: BrainPowerReward[],
  glasses: string[] = [],
): MilestoneAward[] {
  return [
    ...rewards.flatMap((reward) => getCrossedMilestones(reward)),
    ...glasses.map((key) => ({ key, kind: "glasses" as const })),
  ];
}

export async function assembleStory(
  tx: TransactionClient,
  {
    bonusReward,
    completionId,
    facts,
    missions,
    planItemId,
    userId,
  }: {
    bonusReward?: BrainPowerReward | null;
    completionId: string;
    facts: StoryFacts;
    missions?: MissionFacts;
    planItemId?: string | null;
    userId: string;
  },
): Promise<CompletionStory> {
  const rewards = [facts.brainPower, ...(bonusReward ? [bonusReward] : [])];
  const crossed = getEarnedMilestoneKeys(rewards, facts.glasses);

  const badge =
    planItemId && facts.opening.kind === "duelOutcome" && facts.opening.outcome === "won"
      ? getTrapHunterBadge(planItemId)
      : null;

  const awards = [...crossed, ...(badge ? [badge] : [])];

  const [milestones, certificates] = await loadEarnedAwards(tx, {
    awards,
    codes: facts.certificateCodes,
    userId,
  });

  const brainPower =
    bonusReward && getReached({ brainPower: bonusReward, energy: facts.energy }).level
      ? bonusReward
      : facts.brainPower;

  const { energy, level } = getReached({ brainPower, energy: facts.energy });

  const opening =
    facts.opening.kind === "duelOutcome"
      ? { ...facts.opening, badgeId: milestones.find(({ kind }) => kind === "badge")?.id ?? null }
      : facts.opening;

  const earned = milestones.filter(({ kind }) => kind !== "badge");
  const milestone = pickCeremony(earned.map((row) => ({ ...row, shownAt: null })));
  const award = milestone && milestoneBeat(milestone);
  const certificate = certificates[0];

  const beats: StoryBeat[] = [opening];

  if (level) {
    beats.push({
      ...level,
      brainPower: brainPower.after,
      id: `level:${completionId}`,
      kind: "level",
    });
  }

  if (energy !== null) {
    beats.push({ id: `energy:${completionId}`, kind: "energy", reached: energy });
  }

  if (missions && (missions.completed.length > 0 || missions.bonus.paid)) {
    beats.push({ ...missions, id: `missions:${completionId}`, kind: "missions" });
  }

  if (award) {
    beats.push(award);
  }

  if (certificate) {
    beats.push(certificateBeat(certificate.code));
  }

  if (facts.chapter) {
    beats.push(facts.chapter);
  }

  return { beats, completionId, version: 1 };
}

export async function keepBlockStory({
  blockId,
  userId,
}: {
  blockId: string;
  userId: string;
}): Promise<{ completedAt: Date | null; story?: CompletionStory }> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM study_session_blocks WHERE id = ${blockId}::uuid FOR UPDATE`;

    const block = await tx.studySessionBlock.findFirstOrThrow({
      select: {
        completedAt: true,
        id: true,
        payload: true,
        session: { select: { startSnapshot: true } },
      },
      where: { id: blockId, session: { userId } },
    });

    const { missionResult, planItemId, story, storyFacts } = readBlockPayload(block);

    if (story || !storyFacts) {
      return { completedAt: block.completedAt, story };
    }

    const stored = await assembleStory(tx, {
      bonusReward: missionResult?.fullMealPaid
        ? readFullMealReward(block.session.startSnapshot)
        : null,
      completionId: blockId,
      facts: {
        ...storyFacts,
        glasses: [...(storyFacts.glasses ?? []), ...(missionResult?.glasses ?? [])],
      },
      missions: missionResult?.story,
      planItemId,
      userId,
    });

    await tx.$executeRaw`
      UPDATE study_session_blocks
      SET payload = payload || jsonb_build_object('story', ${JSON.stringify(stored)}::jsonb)
      WHERE id = ${blockId}::uuid
    `;

    return { completedAt: block.completedAt, story: stored };
  });
}

export async function withLiveAwards({
  completedAt,
  story,
  userId,
}: {
  completedAt: Date | null;
  story: CompletionStory;
  userId: string;
}): Promise<CompletionStory> {
  const earnedMilestone = story.beats.find((beat) => beat.kind === "milestone");
  const earnedCertificate = story.beats.find((beat) => beat.kind === "certificate");

  const [milestones, certificate] = await Promise.all([
    prisma.milestone.findMany({
      where: {
        ...(earnedMilestone
          ? { id: earnedMilestone.milestoneId }
          : {
              ...(completedAt && { earnedAt: { lt: completedAt } }),
              kind: { not: "badge" },
              shownAt: null,
            }),
        userId,
      },
    }),
    prisma.certificate.findFirst({
      orderBy: [{ createdAt: "asc" }, { code: "asc" }],
      select: { code: true, shownAt: true },
      where: {
        ...(earnedCertificate
          ? { code: earnedCertificate.code }
          : { ...(completedAt && { createdAt: { lt: completedAt } }), shownAt: null }),
        userId,
      },
    }),
  ]);

  const unshownMilestone = pickCeremony(milestones);
  const carriedMilestone = !earnedMilestone && unshownMilestone && milestoneBeat(unshownMilestone);
  const carriedCertificate = !earnedCertificate && certificate;
  const beats = story.beats.filter((beat) => !AWARD_AND_CHAPTER.some((kind) => beat.kind === kind));

  if (earnedMilestone) {
    beats.push({ ...earnedMilestone, shownAt: milestones[0]?.shownAt?.toISOString() ?? null });
  } else if (carriedMilestone) {
    beats.push({ ...carriedMilestone, carried: true, shownAt: null });
  }

  if (earnedCertificate) {
    beats.push({ ...earnedCertificate, shownAt: certificate?.shownAt?.toISOString() ?? null });
  } else if (carriedCertificate) {
    beats.push({ ...certificateBeat(carriedCertificate.code), carried: true, shownAt: null });
  }

  beats.push(...story.beats.filter((beat) => beat.kind === "chapter"));

  return { ...story, beats };
}
