import { randomUUID } from "node:crypto";
import { type TeamsCompany, type User, db, foundRow, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { anEmail } from "./an-email";
import { payingTeam } from "./paying-team";

type Company = Awaited<ReturnType<typeof payingTeam>>;

type Place = {
  company?: Company;
  daysThere?: number;
  language?: string;
  ownCourses?: TeamsCompany["ownCourses"];
  user?: User;
};

export async function coveredLearner({
  company,
  daysThere = 30,
  language,
  ownCourses = "everyone",
  user,
}: Place = {}) {
  const [place, account] = await Promise.all([company ?? payingTeam(), user ?? userFixture()]);
  const { db: client, organizationId } = place;
  const fromDay = toUTCMidnight(new Date(Date.now() - daysThere * MS_PER_DAY));

  await client.update(tables.teamsCompanies).set({ ownCourses });

  const person = foundRow(
    await client
      .insert(tables.teamsPeople)
      .values({
        approvedAt: fromDay,
        email: `${randomUUID()}@finch.example`,
        name: account.name,
        userId: account.id,
      })
      .returning(),
  );

  await client.insert(tables.teamsStays).values({ fromDay, personId: person.id });

  if (language) {
    const assignment = foundRow(
      await client
        .insert(tables.teamsAssignments)
        .values({ kind: "language", language })
        .returning(),
    );

    await client
      .insert(tables.teamsWorks)
      .values({ assignmentId: assignment.id, kind: "language", personId: person.id });
  }

  return { ...place, organizationId, personId: person.id, user: account };
}

export async function addOwner({ db: client }: Pick<Company, "db">): Promise<void> {
  const owner = foundRow(
    await client
      .insert(tables.teamsPeople)
      .values({ approvedAt: new Date(), email: anEmail(), name: "Victor Hale", role: "owns" })
      .returning(),
  );

  await client
    .insert(tables.teamsStays)
    .values({ fromDay: toUTCMidnight(new Date()), personId: owner.id });
}

export async function ownGoals(userId: string) {
  const [excel, spanish] = await Promise.all([
    goalFixture({ timezone: "UTC", title: "Excel formulas", userId }),
    goalFixture({ kind: "language", targetLanguage: "es", timezone: "UTC", userId }),
  ]);

  return { excel, spanish };
}

export function findOwnHolds(userId: string) {
  return db.query.brandHolds.findMany({ orderBy: { id: "asc" }, where: { userId } });
}
