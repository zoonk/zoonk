import "server-only";
import { db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getSavedMindMapsCacheTag } from "../../cache/tags";
import { findCountedGoals } from "../../lesson-player/_utils/lesson-runs";
import { getLearnerScope } from "../_utils/learner-scope";

/** GET-only fact: every map the learner saved, oldest first; on a company's site, only from a goal there. */
export async function readSavedMindMaps(userId: string) {
  "use cache: private";

  cacheTag(getSavedMindMapsCacheTag(userId));

  const learner = await getLearnerScope();
  const goalIds = await findCountedGoals(db, { ...learner, userId });

  return db.query.savedMindMaps.findMany({
    columns: { goalId: true, kind: true, targetId: true, title: true },
    orderBy: { createdAt: "asc" },
    where: { userId, ...(goalIds && { goalId: { in: [...goalIds] } }) },
  });
}
