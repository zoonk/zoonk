import { randomUUID } from "node:crypto";
import { type TeamsPerson, prisma } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { type SystemDb, systemDb } from "../access/system-db";
import { NOTHING_MADE } from "../joining/_utils/list-contract";
import { writtenCourse } from "./course-of";
import { makeDraft } from "./draft-training";
import { makeOwnThings } from "./own-things";
import { makeFirstMonth } from "./path-world";
import { makePractices } from "./practice-world";
import { addRequired } from "./required-world";
import { signedInAs } from "./sign-in";

const FIRST_DAY = new Date("2026-03-02");
const LAST_DAY = new Date("2026-11-30");

/** What the last lesson of the course given to Support needs, in percent. */
const MARK = 80;

type Role = TeamsPerson["role"];
type GroupName = "Support" | "Warehouse";

type Seat = {
  group?: GroupName;
  leads?: boolean;
  left?: boolean;
  name: string;
  role?: Role;
  waits?: boolean;
};

/** One of every kind there is at a company, and enough in Support for what's said of five. */
const SEATS = {
  carla: { group: "Warehouse", name: "Carla Mendes" },
  elena: { group: "Warehouse", leads: true, name: "Elena Petrova" },
  former: { group: "Support", left: true, name: "Paula Reyes" },
  leo: { group: "Support", leads: true, name: "Leo Martins" },
  marcus: { group: "Support", name: "Marcus Lee" },
  maya: { name: "Maya Torres", role: "runs" },
  nina: { group: "Support", name: "Nina Park" },
  noah: { group: "Support", name: "Noah Fischer" },
  priya: { group: "Support", name: "Priya Raman" },
  victor: { name: "Victor Hale", role: "owns" },
  waiting: { name: "Grace Osei", waits: true },
  writer: { group: "Support", name: "Aisha Bello", role: "writes" },
} as const satisfies Record<string, Seat>;

export type Persona = keyof typeof SEATS;

/** Everybody who works in Support, whoever leads it included. */
const SUPPORT = ["leo", "marcus", "nina", "noah", "priya", "writer"] as const;

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The keys of `SEATS`.
export const PERSONAS = Object.keys(SEATS).toSorted() as Persona[];

export async function makeCompany(attrs: { name?: string } = {}) {
  const organization = await organizationFixture({
    kind: "teams",
    name: attrs.name ?? "Finch Home",
    slug: `teams-${randomUUID()}`,
  });

  const address = `finch-${randomUUID()}`;
  const db = systemDb(prisma, organization.id);

  await db.teamsCompany.create({
    data: {
      address,
      country: "US",
      languages: ["en", "es"],
      region: "NY",
      timeZone: "America/New_York",
    },
  });

  return { address, db, organizationId: organization.id };
}

type SeatedPerson = { id: string; userId: string };

async function seat(
  db: SystemDb,
  {
    groups,
    seat: { group, leads = false, left = false, name, role = "learns", waits = false },
  }: { groups: ReadonlyMap<string, string>; seat: Seat },
): Promise<SeatedPerson> {
  const user = await userFixture({ name });

  const person = await db.teamsPerson.create({
    data: {
      approvedAt: waits ? null : FIRST_DAY,
      email: `${name.toLowerCase().replaceAll(" ", ".")}@finch.example`,
      firstDay: FIRST_DAY,
      leftOn: left ? LAST_DAY : null,
      name,
      role,
      userId: user.id,
    },
  });

  if (!waits) {
    await db.teamsStay.create({
      data: { fromDay: FIRST_DAY, personId: person.id, toDay: left ? LAST_DAY : null },
    });
  }

  const groupId = group && groups.get(group);

  if (groupId) {
    await db.teamsGroupPerson.create({
      data: { groupId, joinedOn: FIRST_DAY, leads, personId: person.id },
    });
  }

  return { id: person.id, userId: user.id };
}

function payFor(organizationId: string) {
  return prisma.subscription.create({
    data: {
      periodStart: FIRST_DAY,
      plan: "teams",
      provider: "zoonk",
      referenceId: organizationId,
      status: "active",
    },
  });
}

/** Finch Home: two teams, one of every kind of person, a course given to Support and one to the Warehouse. */
export async function makeTeamsWorld({
  hasOwnThings = false,
  isPaid = true,
}: {
  hasOwnThings?: boolean;
  /** Nothing new is given without a plan. */
  isPaid?: boolean;
} = {}) {
  const company = await makeCompany();
  const { db } = company;

  if (isPaid) {
    await payFor(company.organizationId);
  }

  const groups = await db.teamsGroup.createManyAndReturn({
    data: [{ name: "Support" }, { name: "Warehouse" }],
  });

  const groupIds = new Map(groups.map(({ id, name }) => [name, id]));

  const seated = await Promise.all(
    Object.entries(SEATS).map(
      async ([persona, made]) =>
        [persona, await seat(db, { groups: groupIds, seat: made })] as const,
    ),
  );

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- One for each of `SEATS`.
  const people = Object.fromEntries(seated) as Record<Persona, SeatedPerson>;

  const groupId = (name: GroupName) => groupIds.get(name) ?? "";

  const give = async ({
    group,
    title,
    to,
  }: {
    group: GroupName;
    title: string;
    to: readonly Persona[];
  }) => {
    const training = await db.teamsTraining.create({
      data: { keeperId: people.writer.id, state: "ready", title },
    });

    const assignment = await db.teamsAssignment.create({
      data: {
        dueOn: new Date("2026-04-10"),
        givenById: people.maya.id,
        kind: "training",
        trainingId: training.id,
      },
    });

    await db.teamsAssignmentTarget.create({
      data: { assignmentId: assignment.id, groupId: groupId(group) },
    });

    const works = await db.teamsWork.createManyAndReturn({
      data: to.map((persona) => ({
        assignmentId: assignment.id,
        dueOn: assignment.dueOn,
        kind: "training" as const,
        personId: people[persona].id,
        trainingId: training.id,
      })),
    });

    return {
      assignmentId: assignment.id,
      trainingId: training.id,
      workOf: (persona: Persona) =>
        works.find(({ personId }) => personId === people[persona].id)?.id ?? "",
    };
  };

  const [refunds, { courseId, lessons }] = await Promise.all([
    give({ group: "Support", title: "Refunds after 30 days", to: SUPPORT }),
    writtenCourse(company.organizationId),
  ]);

  const { trainingId } = refunds;

  await Promise.all([
    db.teamsTraining.updateMany({ data: { mark: MARK }, where: { id: trainingId } }),
    db.teamsEdition.create({ data: { courseId, language: "en", readyAt: FIRST_DAY, trainingId } }),
  ]);

  const lifting = await give({ group: "Warehouse", title: "Safe lifting", to: ["carla", "elena"] });

  const own = await makeOwnThings({
    courseId,
    db,
    isEmpty: !hasOwnThings,
    lessonId: lessons[0]?.id ?? "",
    people,
    personas: SUPPORT,
  });

  const list = await db.teamsImport.create({
    data: {
      appliedAt: new Date(),
      fileName: "people.csv",
      kind: "people",
      made: { ...NOTHING_MADE, state: "added" },
      rows: { add: [], change: [], leave: [] },
    },
  });

  const practices = await makePractices({ db, isAsked: hasOwnThings, people });

  const required = await addRequired({
    db,
    hasPolicy: hasOwnThings,
    organizationId: company.organizationId,
    people,
    refunds,
  });

  const draft = await makeDraft(company);
  const month = await makeFirstMonth({ db, isEmpty: !hasOwnThings, people });

  return {
    ...company,
    /** A course nobody said yes to. */
    draft,
    ...required,
    ...own,
    /** A list that was already added, and can be undone. */
    addedListId: list.id,
    /** Runs as one of its people. */
    as: <T>(persona: Persona, run: () => Promise<T>) => signedInAs(people[persona].userId, run),
    groupId,
    lifting,
    ...month,
    people,
    ...practices,
    /** Given to Support, with three lessons. The last is a check. */
    refunds: { ...refunds, courseId, lessons },
  };
}

export type TeamsWorld = Awaited<ReturnType<typeof makeTeamsWorld>>;
