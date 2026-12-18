import "server-only";
import { prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getLearningProfileCacheTag } from "../../cache/tags";
import { writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { getSession } from "../../users/get-session";
import { toSayingView } from "./_utils/saying-view";
import { writeSaying } from "./_utils/saying-writes";
import {
  type SayingInput,
  type SayingView,
  type SayingWriteResult,
  sayingInputSchema,
} from "./saying-contract";

/** Saves a sentence the learner wrote in their settings, for one of their goals or all of them. */
export async function addSaying(
  input: SayingInput,
): Promise<SayingWriteResult<{ saying: SayingView }>> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  const { goalId, text } = sayingInputSchema.parse(input);

  const goal = goalId
    ? await prisma.goal.findFirst({
        select: { id: true },
        where: { id: goalId, status: { not: "archived" }, userId },
      })
    : null;

  if (goalId && !goal) {
    return { status: "notFound" };
  }

  const saying = await writeLearnerChange({ userId }, (tx) =>
    writeSaying(tx, { goalId, source: "settings", text, userId }),
  );

  revalidateCacheTags([getLearningProfileCacheTag(userId)]);
  return { saying: toSayingView(saying), status: "saved" };
}
