import "server-only";
import { randomUUID } from "node:crypto";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getLearningProfileCacheTag, getOnboardingDraftsCacheTag } from "../../cache/tags";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { readLearningProfile } from "../../learner/facts/learning-profile";
import { getSession } from "../../users/get-session";
import { readDraftSources } from "./_utils/draft-material";
import { type StartMaterial, type StartMaterialInput } from "./onboarding-contract";

type SaveResult =
  | { material: StartMaterial; status: "saved" }
  | { status: "conflict" | "materialUnavailable" | "unauthorized" };

/** zoonk.com's own start box: a company's site has its own box and never reads or fills this one. */
export async function getStartMaterial(): Promise<StartMaterial | null> {
  const session = await getSession();

  if (!session || session.user.isAnonymous) {
    return null;
  }

  const userId = session.user.id;
  const profile = await readLearningProfile(userId);

  const { sources } = await readDraftSources({
    organizationId: null,
    sourceIds: profile?.startSourceIds ?? [],
    userId,
  });

  return { revision: profile?.startRevision ?? null, sources };
}

export async function saveStartMaterial(input: StartMaterialInput): Promise<SaveResult> {
  const session = await getSession();

  if (!session || session.user.isAnonymous) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  const result = await writeLearnerChange<SaveResult>({ userId }, async (tx) => {
    const profile = await tx.orm.public.UserLearningProfile.where({ userId }).first();

    if ((profile?.startRevision ?? null) !== input.revision) {
      return unchanged({ status: "conflict" });
    }

    const { materialMissing, sources } = await readDraftSources(
      { organizationId: null, sourceIds: input.sourceIds, userId },
      tx,
    );

    if (materialMissing) {
      return unchanged({ status: "materialUnavailable" });
    }

    const revision = randomUUID();
    const data = { startRevision: revision, startSourceIds: sources.map((source) => source.id) };

    await tx.orm.public.UserLearningProfile.upsert({
      conflictOn: ["userId"],
      create: { ...data, userId },
      update: data,
    });

    return { material: { revision, sources }, status: "saved" };
  });

  if (result.status === "saved") {
    revalidateCacheTags([getLearningProfileCacheTag(userId), getOnboardingDraftsCacheTag(userId)]);
  }

  return result;
}
