import "server-only";
import { randomUUID } from "node:crypto";
import { db, sql, tables, type TeamsProof, type TeamsWork } from "@zoonk/db";
import {
  type CompanyWriter,
  type SeededCompany,
  writeCompany,
} from "../src/teams/seed/write-company";

const PEOPLE = 5000;
const SHOPS = 125;
const LOT = 1000;
const YEAR = 365;

/** Given to everybody in the last year, besides the three courses somebody can open. */
const PAST_COURSES = 9;

/** One person in so many hasn't begun what's open, or has. */
const STARTED_EVERY = 3;
const DONE_EVERY = 2;

const MINUTES = 12;
const DAYS_BETWEEN = 35;

const FIRST = ["Ada", "Ben", "Cleo", "Dov", "Esme", "Finn", "Gia", "Hal", "Ines", "Jude"] as const;
const LAST = ["Abbot", "Birch", "Cole", "Drew", "Ellis", "Frost", "Gray", "Hart"] as const;

const at = (name: string) => `oakmere-${name}@zoonk.test`;

/** Groceries, with 125 shops and a year behind it: how every page of a company reads when there's a lot of it. */
const OAKMERE: SeededCompany = {
  address: "oakmere-markets",
  city: "Columbus",
  color: "#7a4b1e",
  country: "US",
  groups: Array.from({ length: SHOPS }, (_, index) => `Shop ${index + 1}`),
  languages: ["en", "es"],
  name: "Oakmere Markets",
  pays: "contract",
  people: [
    { email: at("olive"), firstDay: 900, name: "Olive Marsh", role: "owns" },
    { email: at("ray"), firstDay: 900, name: "Ray Quill", role: "runs" },
    { email: at("lena"), firstDay: 800, group: "Shop 1", leads: true, name: "Lena Voss" },
  ],
  region: "OH",
  size: PEOPLE,
  timeZone: "America/New_York",
  work: ["selfServiceStore"],
};

type Given = { assignmentId: string; daysAgo: number; title: string; trainingId: string };
type Hired = { id: string; index: number; name: string };

/** One lot after another, so the database never holds a write of fifty thousand rows. */
async function inLots<Row>(
  rows: readonly Row[],
  write: (lot: Row[]) => Promise<unknown>,
): Promise<void> {
  await Array.from({ length: Math.ceil(rows.length / LOT) }, (_, index) =>
    rows.slice(index * LOT, (index + 1) * LOT),
  ).reduce<Promise<void>>(async (earlier, lot) => {
    await earlier;
    await write(lot);
  }, Promise.resolve());
}

async function hire(company: CompanyWriter): Promise<Hired[]> {
  const { db: client } = company;
  const shops = await client.query.teamsGroups.findMany({ orderBy: { createdAt: "asc" } });

  const people = Array.from({ length: PEOPLE }, (_, index) => ({
    email: at(String(index)),
    id: randomUUID(),
    index,
    joined: company.day(YEAR + (index % YEAR)),
    name: `${FIRST[index % FIRST.length]} ${LAST[index % LAST.length]} ${index}`,
    userId: randomUUID(),
  }));

  await inLots(people, (lot) =>
    db
      .insert(tables.users)
      .values(
        lot.map(({ email, name, userId }) => ({
          email,
          emailVerified: true,
          id: userId,
          name,
          username: email.split("@")[0],
        })),
      ),
  );

  await inLots(people, (lot) =>
    client
      .insert(tables.teamsPeople)
      .values(
        lot.map(({ email, id, joined, name, userId }) => ({
          approvedAt: joined,
          email,
          firstDay: joined,
          id,
          name,
          userId,
        })),
      ),
  );

  await inLots(people, (lot) =>
    client
      .insert(tables.teamsStays)
      .values(lot.map(({ id, joined }) => ({ fromDay: joined, personId: id }))),
  );

  await inLots(people, (lot) =>
    client.insert(tables.teamsGroupPeople).values(
      lot.flatMap(({ id, index, joined }) => {
        const shop = shops[index % shops.length];

        return shop
          ? [{ groupId: shop.id, joinedOn: joined, leads: index < SHOPS, personId: id }]
          : [];
      }),
    ),
  );

  return people;
}

async function giveToAll(company: CompanyWriter): Promise<Given[]> {
  const { db: client } = company;

  const written = [
    await company.addCourse("answering", { isOpen: true, keeper: "Lena Voss" }),
    await company.addCourse("lifting", { keeper: "Lena Voss" }),
    await company.addCourse("refunds", { keeper: "Lena Voss" }),
  ];

  const past = await client
    .insert(tables.teamsTrainings)
    .values(
      Array.from({ length: PAST_COURSES }, (_, index) => ({
        cardId: index === 0 ? "us-harassment" : null,
        state: "ready",
        title: `Working safely, part ${index + 1}`,
      })),
    )
    .returning();

  const courses = [
    ...written.map(({ title, trainingId }) => ({ title, trainingId })),
    ...past.map(({ id, title }) => ({ title, trainingId: id })),
  ];

  const assignments = await client
    .insert(tables.teamsAssignments)
    .values(
      courses.map(({ trainingId }, index) => ({
        createdAt: company.at(index * DAYS_BETWEEN + 1),
        dueOn: company.day(index * DAYS_BETWEEN - DAYS_BETWEEN / 2),
        forEveryone: true,
        givenById: company.person("Ray Quill").id,
        kind: "training",
        trainingId,
      })),
    )
    .returning();

  return assignments.flatMap(({ id, trainingId }, index) => {
    const course = courses.find((item) => item.trainingId === trainingId);
    return course ? [{ ...course, assignmentId: id, daysAgo: index * DAYS_BETWEEN + 1 }] : [];
  });
}

/** The newest three are still open for some, and everything older is done. */
function toWork(company: CompanyWriter, { given, person }: { given: Given; person: Hired }) {
  const isRecent = given.daysAgo < DAYS_BETWEEN * 3;
  const isDone = !isRecent || person.index % DONE_EVERY === 0;
  const isStarted = isDone || person.index % STARTED_EVERY === 0;
  const doneOn = company.day(Math.max(given.daysAgo - (person.index % DAYS_BETWEEN), 0));

  return {
    assignmentId: given.assignmentId,
    createdAt: company.at(given.daysAgo),
    doneOn: isDone ? doneOn : null,
    dueOn: company.day(given.daysAgo - DAYS_BETWEEN / 2),
    id: randomUUID(),
    kind: "training" as const,
    personId: person.id,
    plannedMinutes: MINUTES,
    recordedOn: isDone ? doneOn : null,
    startedOn: isStarted ? doneOn : null,
    trainingId: given.trainingId,
    trainingVersion: isStarted ? 1 : null,
  } satisfies Partial<TeamsWork>;
}

async function writeYear(company: CompanyWriter, people: readonly Hired[]): Promise<void> {
  const { db: client } = company;
  const everything = await giveToAll(company);

  const works = people.flatMap((person) =>
    everything.map((given) => ({ given, person, work: toWork(company, { given, person }) })),
  );

  await inLots(works, (lot) =>
    client.insert(tables.teamsWorks).values(lot.map(({ work }) => work)),
  );

  await inLots(
    works.flatMap(({ given, person, work }) =>
      work.doneOn
        ? [
            {
              code: randomUUID(),
              doneOn: work.doneOn,
              personId: person.id,
              personName: person.name,
              plannedMinutes: MINUTES,
              source: "here" as const,
              startedOn: work.startedOn,
              title: given.title,
              trainingId: given.trainingId,
              trainingVersion: 1,
              workId: work.id,
            } satisfies Partial<TeamsProof>,
          ]
        : [],
    ),
    (lot) => client.insert(tables.teamsProofs).values(lot),
  );
}

/**
 * Five thousand people and a year of what they were given, for reading a company's pages at that size. Never part
 * of the ordinary seed: `pnpm --filter @zoonk/core seed --big`.
 */
export async function seedBigCompany(now: Date): Promise<void> {
  const company = await writeCompany(OAKMERE, { now });

  if (!company) {
    return;
  }

  await writeYear(company, await hire(company));
  await company.openMonth();

  // The planner still knows these tables as they were, a few rows each.
  await db.execute(sql`ANALYZE`);
}
