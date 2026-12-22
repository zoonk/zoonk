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

  const sayings = await prisma.learnerSaying.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    where: { removedAt: null, userId },
  });

  return { sayings: sayings.map((saying) => toSayingView(saying)) };
}
