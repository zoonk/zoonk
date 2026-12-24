import { randomUUID } from "node:crypto";
import { likePattern, prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { assert, describe, expect, it } from "vitest";
import { getUserSearchWhere } from "./user-search";

async function searchNames(search: string, tag: string) {
  const where = getUserSearchWhere({ search });
  assert(where);

  const users = await prisma.orm.public.User.where(where)
    .where((user) => user.name.like(likePattern.endsWith(tag)))
    .all();

  return users.map((user) => user.name).toSorted();
}

describe(getUserSearchWhere, () => {
  it("finds `_`, `%` and `\\` only where the name has them", async () => {
    const tag = randomUUID();
    const backslash = String.raw`a\b`;

    await Promise.all(
      ["ana.maria", "anaxmaria", "ana_maria", "100% sure", backslash].map((name) =>
        userFixture({ name: `${name} ${tag}` }),
      ),
    );

    await expect(searchNames("ana_maria", tag)).resolves.toStrictEqual([`ana_maria ${tag}`]);
    await expect(searchNames("%", tag)).resolves.toStrictEqual([`100% sure ${tag}`]);
    await expect(searchNames(backslash, tag)).resolves.toStrictEqual([`${backslash} ${tag}`]);
  });
});
