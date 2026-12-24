import { type Filter, likePattern, or } from "@zoonk/db";

export function getUserSearchWhere({ search }: { search?: string }): Filter<"User"> | undefined {
  if (!search) {
    return;
  }

  const contains = likePattern.contains(search);

  return (user) =>
    or(user.name.ilike(contains), user.email.ilike(contains), user.username.ilike(contains));
}
