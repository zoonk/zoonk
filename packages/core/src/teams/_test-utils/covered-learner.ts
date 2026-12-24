import { randomUUID } from "node:crypto";
import { type TeamsCompany, type User, prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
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
  const { db, organizationId } = place;
  const fromDay = toUTCMidnight(new Date(Date.now() - daysThere * MS_PER_DAY));

  await db.teamsCompany.updateMany({ data: { ownCourses }, where: {} });

  const person = await db.teamsPerson.create({
    data: {
      approvedAt: fromDay,
      email: `${randomUUID()}@finch.example`,
      name: account.name,
      userId: account.id,
    },
  });

  await db.teamsStay.create({ data: { fromDay, personId: person.id } });

  if (language) {
    const assignment = await db.teamsAssignment.create({ data: { kind: "language", language } });

    await db.teamsWork.create({
      data: { assignmentId: assignment.id, kind: "language", personId: person.id },
    });
  }

  return { ...place, organizationId, personId: person.id, user: account };
}

export async function addOwner({ db }: Pick<Company, "db">): Promise<void> {
  const owner = await db.teamsPerson.create({
    data: { approvedAt: new Date(), name: "Victor Hale", role: "owns" },
  });

  await db.teamsStay.create({ data: { fromDay: toUTCMidnight(new Date()), personId: owner.id } });
}

export async function ownGoals(userId: string) {
  const [excel, spanish] = await Promise.all([
    goalFixture({ timezone: "UTC", title: "Excel formulas", userId }),
    goalFixture({ kind: "language", targetLanguage: "es", timezone: "UTC", userId }),
  ]);

  return { excel, spanish };
}

export function findOwnHolds(userId: string) {
  return prisma.brandHold.findMany({ orderBy: { id: "asc" }, where: { userId } });
}
