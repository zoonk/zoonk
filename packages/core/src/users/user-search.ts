import { escapeLike } from "@zoonk/db/utils";

export function getUserSearchWhere({ search }: { search?: string }) {
  if (!search) {
    return;
  }

  const contains = escapeLike(search);

  return {
    OR: [
      { name: { contains, mode: "insensitive" as const } },
      { email: { contains, mode: "insensitive" as const } },
      { username: { contains, mode: "insensitive" as const } },
    ],
  };
}
