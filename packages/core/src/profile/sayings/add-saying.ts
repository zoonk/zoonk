import "server-only";
import { and, prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getLearningProfileCacheTag } from "../../cache/tags";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { getSession } from "../../users/get-session";
import { toSayingView } from "./_utils/saying-view";
import { hasSayingRoom, writeSaying } from "./_utils/saying-writes";
import {
  type SayingInput,
  type SayingView,
  type SayingWriteResult,
  sayingInputSchema,
} from "./saying-contract";

export async function addSaying(
  input: SayingInput,
): Promise<SayingWriteResult<{ saying: SayingView }> | { status: "full" }> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  const { goalId, text } = sayingInputSchema.parse(input);

  const goal = goalId
    ? await prisma.orm.public.Goal.where((row) =>
        and(row.id.eq(goalId), row.status.neq("archived"), row.userId.eq(userId)),
      )
        .select("id")
        .first()
    : null;

  if (goalId && !goal) {
    return { status: "notFound" };
  }

  const saying = await writeLearnerChange({ userId }, async (tx) => {
    if (!(await hasSayingRoom(tx, userId))) {
      return unchanged(null);
    }

    return writeSaying(tx, { goalId, source: "settings", text, userId });
  });

  if (!saying) {
    return { status: "full" };
  }

  revalidateCacheTags([getLearningProfileCacheTag(userId)]);
  return { saying: toSayingView(saying), status: "saved" };
}
