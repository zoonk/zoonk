import "server-only";
import { normalizeUsername } from "@zoonk/auth/username-rules";
import { db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getPersonNameCacheTag } from "../../cache/tags";
import { IS_PUBLIC_PERSON } from "../_utils/page-rows";

/** The name somebody goes by now, for one they left. Null unless their page is public. */
export async function findMovedPage(username: string): Promise<string | null> {
  "use cache: remote";

  const name = normalizeUsername(username);
  cacheTag(getPersonNameCacheTag(name));

  const person = await db.query.users.findFirst({
    columns: { username: true },
    where: { AND: [IS_PUBLIC_PERSON], pastUsernames: { username: name } },
  });

  return person?.username ?? null;
}
