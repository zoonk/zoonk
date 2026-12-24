import "server-only";
import { type BuddyGlasses, type Milestone, and, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { loadUnshownCertificates } from "../certificates/_utils/unshown-certificates";
import { type OwnedCertificateFacts } from "../certificates/certificate-contract";
import { type MilestoneView, serializeMilestone } from "../sessions/completion-contract";
import { pickCeremony } from "./milestone-rules";

/** Returns the highest-priority unshown milestone, or null. */
export async function loadCeremony(
  userId: string,
  preferredGlasses?: BuddyGlasses,
): Promise<Milestone | null> {
  const unshown = await prisma.orm.public.Milestone.where((row) =>
    and(row.kind.neq("badge"), row.shownAt.isNull(), row.userId.eq(userId)),
  ).all();

  return (
    unshown.find(({ key, kind }) => kind === "glasses" && key === preferredGlasses) ??
    pickCeremony(unshown)
  );
}

export type ResultMoments = {
  ceremony: MilestoneView | null;
  certificates: OwnedCertificateFacts[];
};

export const NO_RESULT_MOMENTS: ResultMoments = { ceremony: null, certificates: [] };

/** What a result shows before itself: the unshown certificates, then the one milestone. */
export async function loadResultMoments(
  userId: string,
  preferredGlasses?: BuddyGlasses,
): Promise<ResultMoments> {
  const [ceremony, certificates] = await Promise.all([
    loadCeremony(userId, preferredGlasses),
    loadUnshownCertificates(userId),
  ]);

  return { ceremony: ceremony ? serializeMilestone(ceremony) : null, certificates };
}

export function prefersGlasses(content: unknown, glasses: BuddyGlasses): BuddyGlasses | undefined {
  return isJsonObject(content) && content.glasses === glasses ? glasses : undefined;
}
