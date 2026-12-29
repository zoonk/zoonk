import "server-only";
import { type Milestone, type TransactionClient, asc, desc } from "@zoonk/db";
import { BELT_COLORS_ORDER, getBeltStartBrainPower } from "@zoonk/utils/belt-level";
import { CERTIFICATE_FACTS_INCLUDE } from "../../certificates/_utils/certificate-facts";
import { type OwnedCertificateFacts } from "../../certificates/certificate-contract";
import { type BrainPowerReward } from "../../milestones/milestone-reward";
import {
  type MilestoneAward,
  getCrossedMilestones,
  pickCeremony,
} from "../../milestones/milestone-rules";
import { type StoryBeat } from "../completion-story-contract";

type MilestoneBeat = Extract<StoryBeat, { kind: "milestone" }>;
type CertificateBeat = Extract<StoryBeat, { kind: "certificate" }>;

export function milestoneBeat({ id, key, kind }: Milestone): MilestoneBeat | null {
  if (kind === "badge") {
    return null;
  }

  const belt = kind === "belt" && BELT_COLORS_ORDER.find((color) => color === key);

  return {
    ...(belt && { beltStartBrainPower: getBeltStartBrainPower(belt) }),
    id: `milestone:${id}`,
    key,
    kind: "milestone",
    milestoneId: id,
    milestoneKind: kind,
  };
}

export function certificateBeat(certificate: OwnedCertificateFacts): CertificateBeat {
  const { code } = certificate;
  return { certificate, code, id: `certificate:${code}`, kind: "certificate" };
}

export function getLiveMilestone({
  earned,
  milestones,
}: {
  earned: MilestoneBeat | undefined;
  milestones: Milestone[];
}): MilestoneBeat | null {
  if (earned) {
    return { ...earned, shownAt: milestones[0]?.shownAt?.toISOString() ?? null };
  }

  const unshown = pickCeremony(milestones);
  const carried = unshown && milestoneBeat(unshown);
  return carried && { ...carried, carried: true, shownAt: null };
}

export function getLiveCertificate({
  current,
  earned,
}: {
  current: OwnedCertificateFacts | null;
  earned: CertificateBeat | undefined;
}): CertificateBeat | null {
  if (!earned) {
    return current && { ...certificateBeat(current), carried: true, shownAt: null };
  }

  const facts = current
    ? {
        ...earned.certificate,
        courseId: current.courseId,
        locked: current.locked,
        recipientName: current.recipientName,
        shownAt: current.shownAt,
      }
    : earned.certificate;

  return { ...earned, certificate: facts, shownAt: facts.shownAt };
}

export function loadEarnedAwards(
  tx: TransactionClient,
  { awards, codes, userId }: { awards: MilestoneAward[]; codes?: string[]; userId: string },
) {
  return Promise.all([
    awards.length > 0
      ? tx.query.milestones.findMany({
          orderBy: (row) => [desc(row.earnedAt), asc(row.id)],
          where: { OR: awards, userId },
        })
      : [],
    codes && codes.length > 0
      ? tx.query.certificates.findMany({
          ...CERTIFICATE_FACTS_INCLUDE,
          orderBy: (row) => [asc(row.createdAt), asc(row.code)],
          where: { code: { in: [...codes] }, completedOn: { isNotNull: true }, userId },
        })
      : [],
  ]);
}

export function getEarnedMilestoneKeys(
  rewards: BrainPowerReward[],
  glasses: string[] = [],
): MilestoneAward[] {
  return [
    ...rewards.flatMap((reward) => getCrossedMilestones(reward)),
    ...glasses.map((key) => ({ key, kind: "glasses" as const })),
  ];
}
