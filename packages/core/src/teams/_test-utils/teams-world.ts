import { randomUUID } from "node:crypto";
import { type TeamsPerson, db, eq, foundRow, tables } from "@zoonk/db";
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

const SUPPORT = ["leo", "marcus", "nina", "noah", "priya", "writer"] as const;

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The keys of `SEATS`.
export const PERSONAS = Object.keys(SEATS).toSorted() as Persona[];

export async function makeCompany(
  attrs: { country?: string; name?: string; timeZone?: string } = {},
) {
  const organization = await organizationFixture({
    kind: "teams",
    name: attrs.name ?? "Finch Home",
    slug: `teams-${randomUUID()}`,
  });

  const address = `finch-${randomUUID()}`;
  const client = systemDb(db, organization.id);

  await client
    .insert(tables.teamsCompanies)
    .values({
      address,
      country: attrs.country ?? "US",
      languages: ["en", "es"],
      region: "NY",
      timeZone: attrs.timeZone ?? "America/New_York",
    });

  return { address, db: client, organizationId: organization.id };
}

type SeatedPerson = { id: string; userId: string };

async function seat(
  client: SystemDb,
  {
    groups,
    seat: { group, leads = false, left = false, name, role = "learns", waits = false },
  }: { groups: ReadonlyMap<string, string>; seat: Seat },
): Promise<SeatedPerson> {
  const user = await userFixture({ name });

  const person = foundRow(
    await client
      .insert(tables.teamsPeople)
      .values({
        approvedAt: waits ? null : FIRST_DAY,
        email: `${name.toLowerCase().replaceAll(" ", ".")}@finch.example`,
        firstDay: FIRST_DAY,
        leftOn: left ? LAST_DAY : null,
        name,
        role,
        userId: user.id,
      })
      .returning(),
  );

  if (!waits) {
    await client
      .insert(tables.teamsStays)
      .values({ fromDay: FIRST_DAY, personId: person.id, toDay: left ? LAST_DAY : null });
  }

  const groupId = group && groups.get(group);

  if (groupId) {
    await client
      .insert(tables.teamsGroupPeople)
      .values({ groupId, joinedOn: FIRST_DAY, leads, personId: person.id });
  }

  return { id: person.id, userId: user.id };
}

function payFor(organizationId: string) {
  return db
    .insert(tables.subscriptions)
    .values({
      periodStart: FIRST_DAY,
      plan: "teams",
      provider: "zoonk",
      referenceId: organizationId,
      status: "active",
    })
    .returning()
    .then(foundRow);
}

export async function makeTeamsWorld({
  hasOwnThings = false,
  isPaid = true,
}: { hasOwnThings?: boolean; isPaid?: boolean } = {}) {
  const company = await makeCompany();
  const { db: client } = company;

  if (isPaid) {
    await payFor(company.organizationId);
  }

  const groups = await client
    .insert(tables.teamsGroups)
    .values([{ name: "Support" }, { name: "Warehouse" }])
    .returning();

  const groupIds = new Map(groups.map(({ id, name }) => [name, id]));

  const seated = await Promise.all(
    Object.entries(SEATS).map(
      async ([persona, made]) =>
        [persona, await seat(client, { groups: groupIds, seat: made })] as const,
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
    const training = foundRow(
      await client
        .insert(tables.teamsTrainings)
        .values({ keeperId: people.writer.id, state: "ready", title })
        .returning(),
    );

    const assignment = foundRow(
      await client
        .insert(tables.teamsAssignments)
        .values({
          dueOn: new Date("2026-04-10"),
          givenById: people.maya.id,
          kind: "training",
          trainingId: training.id,
        })
        .returning(),
    );

    await client
      .insert(tables.teamsAssignmentTargets)
      .values({ assignmentId: assignment.id, groupId: groupId(group) });

    const works = await client
      .insert(tables.teamsWorks)
      .values(
        to.map((persona) => ({
          assignmentId: assignment.id,
          dueOn: assignment.dueOn,
          kind: "training",
          personId: people[persona].id,
          trainingId: training.id,
        })),
      )
      .returning();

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
    client
      .update(tables.teamsTrainings)
      .set({ mark: MARK })
      .where(eq(tables.teamsTrainings.id, trainingId)),
    client
      .insert(tables.teamsEditions)
      .values({ courseId, language: "en", readyAt: FIRST_DAY, trainingId }),
  ]);

  const lifting = await give({ group: "Warehouse", title: "Safe lifting", to: ["carla", "elena"] });

  const own = await makeOwnThings({
    courseId,
    db: client,
    isEmpty: !hasOwnThings,
    lessonId: lessons[0]?.id ?? "",
    people,
    personas: SUPPORT,
  });

  const list = foundRow(
    await client
      .insert(tables.teamsImports)
      .values({
        appliedAt: new Date(),
        fileName: "people.csv",
        kind: "people",
        made: { ...NOTHING_MADE, state: "added" },
        rows: { add: [], change: [], leave: [] },
      })
      .returning(),
  );

  const practices = await makePractices({ db: client, isAsked: hasOwnThings, people });

  const required = await addRequired({
    db: client,
    hasPolicy: hasOwnThings,
    organizationId: company.organizationId,
    people,
    refunds,
  });

  const draft = await makeDraft(company);
  const month = await makeFirstMonth({ db: client, isEmpty: !hasOwnThings, people });

  return {
    ...company,
    draft,
    ...required,
    ...own,
    addedListId: list.id,
    as: <T>(persona: Persona, run: () => Promise<T>) => signedInAs(people[persona].userId, run),
    groupId,
    lifting,
    ...month,
    people,
    ...practices,
    refunds: { ...refunds, courseId, lessons },
  };
}

export type TeamsWorld = Awaited<ReturnType<typeof makeTeamsWorld>>;
