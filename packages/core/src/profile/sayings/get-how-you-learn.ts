import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getLearningProfileCacheTag } from "../../cache/tags";
import { getSession } from "../../users/get-session";
import { toSayingView } from "./_utils/saying-view";
import { type HowYouLearnView } from "./saying-contract";

export async function getHowYouLearn(): Promise<HowYouLearnView | null> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return null;
  }

  const userId = session.user.id;
  cacheTag(getLearningProfileCacheTag(userId));

  const sayings = await prisma.orm.public.LearnerSaying.where({ removedAt: null, userId })
    .orderBy([(row) => row.createdAt.asc(), (row) => row.id.asc()])
    .all();

  return { sayings: sayings.map((saying) => toSayingView(saying)) };
}
