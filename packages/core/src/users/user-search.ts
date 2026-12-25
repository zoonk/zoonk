import { type Filter } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";

export function getUserSearchWhere({ search }: { search: string }) {
  const contains = escapeLike(search);

  return {
    OR: [
      { name: { ilike: `%${contains}%` } },
      { email: { ilike: `%${contains}%` } },
      { username: { ilike: `%${contains}%` } },
    ],
  } satisfies Filter<"users">;
}
