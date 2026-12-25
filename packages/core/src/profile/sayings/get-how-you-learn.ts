import "server-only";
import { asc, db } from "@zoonk/db";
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

  const sayings = await db.query.learnerSayings.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { removedAt: { isNull: true }, userId },
  });

  return { sayings: sayings.map((saying) => toSayingView(saying)) };
}
