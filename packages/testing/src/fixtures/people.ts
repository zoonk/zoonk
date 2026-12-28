import { randomUUID } from "node:crypto";
import { type Profile, type Project, db, eq, foundRow, tables } from "@zoonk/db";
import { type FixtureAttrs } from "./_utils/fixture-attrs";
import { userFixture } from "./users";

/** An account with a username and a page, public unless `profile` says otherwise. */
export async function personFixture({
  name = "Lena Brandt",
  profile,
}: { name?: string; profile?: FixtureAttrs<Profile> } = {}) {
  const user = await userFixture({ name });
  const username = `person_${randomUUID().replaceAll("-", "").slice(0, 12)}`;

  await db.update(tables.users).set({ username }).where(eq(tables.users.id, user.id));

  await db
    .insert(tables.profiles)
    .values({
      adultOn: new Date("2026-12-01T00:00:00Z"),
      language: "en",
      publishedAt: new Date("2026-12-01T12:00:00Z"),
      ...profile,
      userId: user.id,
    })
    .returning()
    .then(foundRow);

  return { ...user, username };
}

/** Something they made, shown on their page. */
export function projectFixture(attrs: FixtureAttrs<Project> & Pick<Project, "userId">) {
  return db
    .insert(tables.projects)
    .values({ isShown: true, position: 0, title: "A folding boat", ...attrs })
    .returning()
    .then(foundRow);
}
