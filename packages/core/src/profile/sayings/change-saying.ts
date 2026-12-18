import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getLearningProfileCacheTag } from "../../cache/tags";
import { writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { getSession } from "../../users/get-session";
import { toSayingView } from "./_utils/saying-view";
import { changeSaying } from "./_utils/saying-writes";
import { type SayingView, type SayingWriteResult, sayingEditSchema } from "./saying-contract";

async function applyChange({ id, text }: { id: string; text: string | null }) {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" as const };
  }

  const userId = session.user.id;

  if (!isUuid(id)) {
    return { status: "notFound" as const };
  }

  const saying = await writeLearnerChange({ userId }, (tx) =>
    changeSaying(tx, { id, text, userId }),
  );

  if (!saying) {
    return { status: "notFound" as const };
  }

  revalidateCacheTags([getLearningProfileCacheTag(userId)]);
  return { saying, status: "saved" as const };
}

/** Replaces the words of one of the learner's sayings with what they wrote now. */
export async function editSaying({
  id,
  input,
}: {
  id: string;
  input: { text: string };
}): Promise<SayingWriteResult<{ saying: SayingView }>> {
  const { text } = sayingEditSchema.parse(input);
  const result = await applyChange({ id, text });

  return result.status === "saved"
    ? { saying: toSayingView(result.saying), status: "saved" }
    : result;
}

/** Takes one of the learner's sayings out of everything that reads it. */
export async function removeSaying({ id }: { id: string }): Promise<SayingWriteResult<object>> {
  const result = await applyChange({ id, text: null });
  return result.status === "saved" ? { status: "saved" } : result;
}
