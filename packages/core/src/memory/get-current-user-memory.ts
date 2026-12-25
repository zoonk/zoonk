import "server-only";
import { db, desc } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getLearningProfileCacheTag, getMemoryCacheTag } from "../cache/tags";
import { readLearningProfile } from "../learner/facts/learning-profile";
import { getRequestInstant } from "../learner/facts/request-instant";
import { getSession } from "../users/get-session";
import { currentFactsWhere, toMemoryFactView } from "./_utils/memory-fact-view";
import { type MemoryView } from "./memory-contract";

export async function getCurrentUserMemory(): Promise<MemoryView | null> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return null;
  }

  const userId = session.user.id;

  cacheTag(getMemoryCacheTag(userId), getLearningProfileCacheTag(userId));

  const now = await getRequestInstant();

  const [profile, facts] = await Promise.all([
    readLearningProfile(userId),
    db.query.memoryFacts.findMany({
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: currentFactsWhere({ now, userId }),
    }),
  ]);

  return {
    enabled: profile?.memoryEnabled ?? true,
    facts: facts.map((fact) => toMemoryFactView(fact)),
  };
}
