import "server-only";
import { db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getUserProgressCacheTag } from "../../cache/tags";

/** GET-only fact; authenticated capabilities must derive the userId. */
export async function readUserProgress(userId: string) {
  "use cache: private";

  cacheTag(getUserProgressCacheTag(userId));

  return db.query.userProgress.findFirst({ where: { userId } }).then((row) => row ?? null);
}
