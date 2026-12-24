import "server-only";
import { type Milestone, type TransactionClient, and, or } from "@zoonk/db";
import { BELT_COLORS_ORDER, getBeltStartBrainPower } from "@zoonk/utils/belt-level";
import { withCertificateFacts } from "../../certificates/_utils/certificate-facts";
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
      ? tx.orm.public.Milestone.where({ userId })
          .where((milestone) =>
            or(
              ...awards.map(({ key, kind }) => and(milestone.key.eq(key), milestone.kind.eq(kind))),
            ),
          )
          .orderBy([(milestone) => milestone.earnedAt.desc(), (milestone) => milestone.id.asc()])
          .all()
      : [],
    codes && codes.length > 0
      ? tx.orm.public.Certificate.where({ userId })
          .where((certificate) => certificate.code.in(codes))
          .orderBy([
            (certificate) => certificate.createdAt.asc(),
            (certificate) => certificate.code.asc(),
          ])
          .with(withCertificateFacts)
          .all()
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
