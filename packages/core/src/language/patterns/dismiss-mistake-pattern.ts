import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserProgressCacheTag } from "../../cache/tags";
import { getLearnerScope } from "../../learner/_utils/learner-scope";
import { patternsOf } from "./get-mistake-pattern";

export type DismissMistakePatternResult = { status: "dismissed" | "notFound" | "unauthorized" };

export async function dismissMistakePattern(
  patternId: string,
): Promise<DismissMistakePatternResult> {
  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" };
  }

  const { userId } = learner;

  if (!isUuid(patternId)) {
    return { status: "notFound" };
  }

  const pattern = await prisma.mistakePattern.findFirst({
    select: { dismissedAt: true, id: true },
    where: { id: patternId, ...patternsOf(learner) },
  });

  if (!pattern) {
    return { status: "notFound" };
  }

  if (!pattern.dismissedAt) {
    await prisma.mistakePattern.update({
      data: { dismissedAt: new Date() },
      where: { id: pattern.id },
    });

    revalidateCacheTags([getUserProgressCacheTag(userId)]);
  }

  return { status: "dismissed" };
}
