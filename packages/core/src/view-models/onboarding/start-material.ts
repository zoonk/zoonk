import "server-only";
import { randomUUID } from "node:crypto";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getLearningProfileCacheTag, getOnboardingDraftsCacheTag } from "../../cache/tags";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { readLearningProfile } from "../../learner/facts/learning-profile";
import { getLearnerSession } from "../../users/get-session";
import { readDraftSources } from "./_utils/draft-material";
import { type StartMaterial, type StartMaterialInput } from "./onboarding-contract";

type SaveResult =
  | { material: StartMaterial; status: "saved" }
  | { status: "conflict" | "materialUnavailable" | "unauthorized" };

export async function getStartMaterial(): Promise<StartMaterial | null> {
  const session = await getLearnerSession();

  if (!session || session.user.isAnonymous) {
    return null;
  }

  const userId = session.user.id;
  const profile = await readLearningProfile(userId);
  const { sources } = await readDraftSources({ sourceIds: profile?.startSourceIds ?? [], userId });
  return { revision: profile?.startRevision ?? null, sources };
}

export async function saveStartMaterial(input: StartMaterialInput): Promise<SaveResult> {
  const session = await getLearnerSession();

  if (!session || session.user.isAnonymous) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  const result = await writeLearnerChange<SaveResult>({ userId }, async (tx) => {
    const profile = await tx.userLearningProfile.findUnique({ where: { userId } });

    if ((profile?.startRevision ?? null) !== input.revision) {
      return unchanged({ status: "conflict" });
    }

    const { materialMissing, sources } = await readDraftSources(
      { sourceIds: input.sourceIds, userId },
      tx,
    );

    if (materialMissing) {
      return unchanged({ status: "materialUnavailable" });
    }

    const revision = randomUUID();
    const data = { startRevision: revision, startSourceIds: sources.map((source) => source.id) };

    await tx.userLearningProfile.upsert({
      create: { ...data, userId },
      update: data,
      where: { userId },
    });

    return { material: { revision, sources }, status: "saved" };
  });

  if (result.status === "saved") {
    revalidateCacheTags([getLearningProfileCacheTag(userId), getOnboardingDraftsCacheTag(userId)]);
  }

  return result;
}
