import "server-only";
import { param, preparedRead, prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getUserProgressCacheTag } from "../../cache/tags";

const readProgressRow = preparedRead({ userId: param.uuid }, (values) =>
  prisma.orm.public.UserProgress.where({ userId: values.userId }).prepared.first(),
);

/** GET-only fact; authenticated capabilities must derive the userId. */
export async function readUserProgress(userId: string) {
  "use cache: private";

  cacheTag(getUserProgressCacheTag(userId));

  return readProgressRow({ userId });
}
