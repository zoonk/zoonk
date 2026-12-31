import { db, eq, foundRow, inArray, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { createRandomCode } from "../../../_utils/random-code";
import { CERTIFICATE_CODE_LENGTH } from "../../../certificates/certificate-contract";
import { startedListOutput } from "../../joining/_utils/dropped-list";
import { makeJoinLink } from "../../joining/join-links";
import { startPeopleList } from "../../joining/people-list";
import { makeInspectorLink, openInspectorLink } from "../../proof/inspector";
import { get } from "../ask-teams";
import { innerTeams } from "../capabilities";
import { sheetOf } from "../files-of";
import { type TeamsWorld } from "../teams-world";

const FAR_OFF = new Date("2099-01-08");
const DONE = new Date("2026-04-08");
const HOURS = { days: [1, 2, 3], from: "07:00", to: "15:00" };

async function fillCompany({ db: client, groupId, organizationId }: TeamsWorld): Promise<void> {
  await client
    .update(tables.teamsCompanies)
    .set({
      city: "Albany",
      color: "#1f6b52",
      noticeLine: "Ask Maya anything.",
      wordsItAvoids: ["client"],
      wordsItUses: ["guest"],
      work: ["retail"],
      workingHours: HOURS,
    });

  await db
    .update(tables.organizations)
    .set({ logo: "https://files.example/finch.webp" })
    .where(eq(tables.organizations.id, organizationId));

  await client
    .update(tables.teamsGroups)
    .set({ workingHours: HOURS })
    .where(eq(tables.teamsGroups.id, groupId("Support")));
}

/** Nina has a buddy, a last day and a new team member to meet. Priya is away, and Noah starts today. */
async function fillPlaces({ db: client, groupId, people }: TeamsWorld): Promise<void> {
  const set = (id: string, changes: object) =>
    client.update(tables.teamsPeople).set(changes).where(eq(tables.teamsPeople.id, id));

  const today = new Date(new Date().toISOString().slice(0, "2026-01-15".length));

  await Promise.all([
    set(people.nina.id, {
      buddyId: people.marcus.id,
      buddyUntil: FAR_OFF,
      drawnFace: "fern",
      leavesOn: FAR_OFF,
      place: "Ithaca",
    }),
    set(people.noah.id, {
      buddyId: people.marcus.id,
      firstDay: addDays(today, 2),
      leavesOn: FAR_OFF,
    }),
    set(people.priya.id, { awayFrom: addDays(today, -1), awayUntil: FAR_OFF }),
    client
      .insert(tables.teamsGroupPeople)
      .values({ groupId: groupId("Support"), joinedOn: today, personId: people.waiting.id }),
  ]);
}

/** Some picked a drawn face, and the others show their account's photo. */
async function fillFaces({ db: client, people }: TeamsWorld): Promise<void> {
  const seated = Object.values(people);

  await Promise.all([
    client
      .update(tables.teamsPeople)
      .set({ drawnFace: "maple" })
      .where(eq(tables.teamsPeople.id, people.elena.id)),
    db
      .update(tables.users)
      .set({ image: "https://photos.example/face.webp" })
      .where(
        inArray(
          tables.users.id,
          seated.map(({ userId }) => userId),
        ),
      ),
  ]);
}

/** On the list, and they never logged in. */
async function fillList({ db: client, groupId }: TeamsWorld): Promise<void> {
  const listed = await client
    .insert(tables.teamsPeople)
    .values([
      ...["Grace Osei", "Noah Fischer"].map((name) => ({
        approvedAt: DONE,
        email: `${name.toLowerCase().replaceAll(" ", "-")}@home.example`,
        name,
        role: "writes" as const,
      })),
      { approvedAt: DONE, email: "cida@home.example", name: "Cida Alves", role: "learns" as const },
    ])
    .returning();

  await client
    .insert(tables.teamsGroupPeople)
    .values(
      listed.map(({ id }) => ({ groupId: groupId("Support"), joinedOn: DONE, personId: id })),
    );

  await client
    .insert(tables.teamsStays)
    .values(listed.map(({ id }) => ({ fromDay: DONE, personId: id })));

  await client
    .insert(tables.teamsMessages)
    .values(
      listed.map(({ id }) => ({
        about: "start",
        day: DONE,
        kind: "invite",
        notBefore: DONE,
        personId: id,
        sentAt: DONE,
      })),
    );
}

async function fillProofs(world: TeamsWorld): Promise<void> {
  const { db: client, forklifts, organizationId, pastListId, people, refunds } = world;

  const whose = [
    { personId: people.nina.id, personName: "Nina Park", trainingId: refunds.trainingId },
    { personId: people.carla.id, personName: "Carla Mendes", trainingId: forklifts.trainingId },
  ];

  await client
    .insert(tables.teamsTexts)
    .values({
      hash: "as-signed",
      kind: "policy",
      language: "en",
      title: "Refund policy",
      words: "Nobody pays twice.",
    });

  await client.insert(tables.teamsProofs).values(
    whose.flatMap((person) => [
      {
        ...person,
        code: createRandomCode(CERTIFICATE_CODE_LENGTH),
        doneOn: DONE,
        fileUrl: sheetOf(organizationId),
        language: "en",
        minimumMet: true,
        personNumber: "1042",
        plannedMinutes: 45,
        result: "passed" as const,
        signature: {
          policy: {
            at: "2026-04-08T14:00:00.000Z",
            drawing: "M1 1 L20 20",
            how: "drawn",
            language: "en",
            name: person.personName,
            on: "2026-04-08",
            signedInWith: "google",
            textHash: "as-signed",
          },
        },
        signedInWith: "google",
        source: "here" as const,
        startedOn: DONE,
        taughtAt: "Albany",
        taughtBy: "Sam Okafor",
        taughtOn: DONE,
        textHashes: ["as-signed"],
        title: "Refunds after 30 days",
        trainingVersion: 1,
        validUntil: FAR_OFF,
      },
      {
        ...person,
        code: createRandomCode(CERTIFICATE_CODE_LENGTH),
        confirmedBy: "Maya Torres",
        doneOn: new Date("2025-04-08"),
        fileName: "2025.csv",
        importId: pastListId,
        source: "beforeZoonk" as const,
        title: "Fire safety",
        validUntil: FAR_OFF,
      },
      {
        ...person,
        cardId: "us-harassment-california",
        code: createRandomCode(CERTIFICATE_CODE_LENGTH),
        doneOn: DONE,
        lawGroup: "managers",
        signature: { sheet: { cameOn: "2026-04-09", fileUrl: sheetOf(organizationId) } },
        source: "inPerson" as const,
        title: "Refunds after 30 days",
        why: "The whole name",
      },
    ]),
  );
}

const PEOPLE_ROWS = [
  ["Name", "Email", "Team", "Employee number", "Office", "First day", "Birth date"],
  ["Hugo Silva", "hugo@finch.example", "Night shift", "2001", "Ithaca", "2099-01-08", "1990-02-03"],
  ["Elena Petrov", "", "Warehouses", "", "Albany", "31/02/2099"],
  ["Leo Martins", "leo.martins@finch.example", "Warehouse", "1007", "Albany", "2099-01-08"],
  ["Nin Park", "", "Support", "", ""],
  ["Aisha Bello", "aisha.bello@finch.example", "Support", "1099", "", "2099-01-08"],
  ["Ines Raman", "priya.raman@finch.example", "Support", "", "Ithaca"],
  ["Marcus Lee", "marcus@finch.example", "Support", "1057", "Troy", "2099-01-08"],
];

const NIGHT_ROWS = [
  ["Name", "Email", "Employee number", "First day", "Manager"],
  ["Ida Bloom", "ida@finch.example", "2101", "2099-01-08", "Hugo Silva"],
  ["Ida Bloom", "ida.bloom@finch", "2102", "2099-01-15", ""],
];

const PAST_ROWS = [
  ["Name", "Refunds after 30 days", "Expires", "Notes"],
  ["Nina Park", "2025-10-04", "2026-10-04", ""],
  ["Elena Petrov", "2025-10-04", "", ""],
  ["Nin Park", "2025-10-04", "", ""],
  ["Somebody Else", "2025-10-04", "", ""],
  ["Marcus Lee", "ask Sam", "", "On leave"],
];

/** Leo never logged in and his number is on it with another email, and Noah was on the one before. */
export async function startList(world: TeamsWorld): Promise<{ listId: string }> {
  const { addedListId, db: client, people } = world;

  await client
    .update(tables.teamsPeople)
    .set({ email: "leo@finch.example", number: "1007", userId: null })
    .where(eq(tables.teamsPeople.id, people.leo.id));

  await client
    .update(tables.teamsPeople)
    .set({ importId: addedListId })
    .where(eq(tables.teamsPeople.id, people.noah.id));

  const { id: listId } = await get(world, {
    capability: startPeopleList,
    sent: {
      fileName: "people.csv",
      sheets: [
        { name: "Days", rows: PEOPLE_ROWS },
        { name: "Nights", rows: NIGHT_ROWS },
      ],
    },
  });

  return { listId };
}

/** One line somebody typed, with a slip in the email and a team nobody has. */
export async function startTypedList(world: TeamsWorld): Promise<{ listId: string }> {
  const { id: listId } = await get(world, {
    capability: startPeopleList,
    sent: {
      fileName: null,
      sheets: [
        { name: null, rows: [["Paul Novak", "paul@finch", "Kitchen", "Ask him about his boots"]] },
      ],
    },
  });

  return { listId };
}

export async function startPast(world: TeamsWorld, rows = PAST_ROWS): Promise<string> {
  const { id } = startedListOutput.parse(
    await get(world, {
      capability: innerTeams("startPastTraining"),
      sent: { fileName: "2025.csv", sheets: [{ name: null, rows }] },
    }),
  );

  return id;
}

async function fillLinks(world: TeamsWorld): Promise<void> {
  const { groupId } = world;

  const { path } = await get(world, { capability: makeInspectorLink, sent: { days: 7 } });
  await openInspectorLink({ name: "Ana Rocha", token: path.split("/").at(-1) ?? "" });

  await get(world, {
    capability: makeJoinLink,
    sent: { groupId: groupId("Support"), maxPeople: 5 },
  });
}

async function fillHistory({ db: client, people, refunds }: TeamsWorld): Promise<void> {
  await client
    .insert(tables.teamsHistories)
    .values(
      Array.from({ length: 51 }, () => ({
        aboutId: refunds.trainingId,
        after: { title: "Refunds" },
        before: { title: "Refunds after 30 days" },
        by: "tool" as const,
        personId: people.maya.id,
        personName: "Maya Torres",
        toolName: "Claude",
        what: "changeTraining",
      })),
    );
}

async function connectAi({ organizationId, people }: TeamsWorld): Promise<void> {
  const client = foundRow(
    await db
      .insert(tables.oauthClients)
      .values({ clientId: crypto.randomUUID(), name: "Claude", redirectUris: [], scopes: [] })
      .returning(),
  );

  await db
    .insert(tables.oauthRefreshTokens)
    .values(
      (["maya", "victor", "writer"] as const).map((persona) => ({
        clientId: client.clientId,
        expiresAt: FAR_OFF,
        referenceId: organizationId,
        scopes: [],
        token: crypto.randomUUID(),
        userId: people[persona].userId,
      })),
    );
}

export async function fillPeople(world: TeamsWorld): Promise<void> {
  await fillCompany(world);
  await fillPlaces(world);
  await fillFaces(world);
  await fillList(world);
  await fillProofs(world);
  await fillLinks(world);
  await fillHistory(world);
  await connectAi(world);
}
