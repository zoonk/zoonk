import "server-only";
import { cacheTag } from "next/cache";
import { getLearningProfileCacheTag } from "../../cache/tags";
import {
  type ReadingScripts,
  loadReadingScripts,
} from "../../language/reading-script/_utils/reader-script";

/** GET-only fact behind the capability's authorization; writes read `loadReadingScripts`. */
export async function readReadingScripts(userId: string): Promise<ReadingScripts> {
  "use cache: private";

  cacheTag(getLearningProfileCacheTag(userId));

  return loadReadingScripts(userId);
}
