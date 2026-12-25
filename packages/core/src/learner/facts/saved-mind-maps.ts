import "server-only";
import { db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getSavedMindMapsCacheTag } from "../../cache/tags";
import { findCountedGoals } from "../../lesson-player/_utils/lesson-runs";

/** GET-only fact: every map the learner saved, oldest first; with a company, only from a goal there. */
export async function readSavedMindMaps(userId: string, organizationId?: string | null) {
  "use cache: private";

  cacheTag(getSavedMindMapsCacheTag(userId));

  const goalIds = await findCountedGoals(db, { organizationId, userId });

  return db.query.savedMindMaps.findMany({
    columns: { goalId: true, kind: true, targetId: true, title: true },
    orderBy: { createdAt: "asc" },
    where: { userId, ...(goalIds && { goalId: { in: [...goalIds] } }) },
  });
}
