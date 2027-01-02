import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { beforeAll, describe, expect, it } from "vitest";
import { sofaArrivedTorn } from "../../practice/ready/sofa-arrived-torn";
import { anEmail } from "../_test-utils/an-email";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { type CompanySearch, searchCompany } from "./search-company";

const DAY = new Date("2026-03-02");
const FAR = new Date("2099-01-08");

async function addZephyrs({ db: client, groupId, organizationId, people, refunds }: TeamsWorld) {
  const hire = async (name: string, attrs: { group?: string; left?: boolean; waits?: boolean }) => {
    const person = foundRow(
      await client
        .insert(tables.teamsPeople)
        .values({
          approvedAt: attrs.waits ? null : DAY,
          email: anEmail(),
          leftOn: attrs.left ? DAY : null,
          name,
        })
        .returning(),
    );

    if (attrs.group) {
      await client
        .insert(tables.teamsGroupPeople)
        .values({ groupId: attrs.group, joinedOn: DAY, personId: person.id });
    }
  };

  await Promise.all([
    hire("Zéphyr Support", { group: groupId("Support") }),
    hire("Zéphyr Warehouse", { group: groupId("Warehouse") }),
    hire("Zéphyr Gone", { group: groupId("Support"), left: true }),
    hire("Zéphyr Asking", { waits: true }),
  ]);

  const teach = async (
    title: string,
    attrs: { cardId?: string; isOpen?: boolean; state?: "draft" | "ready" | "retired" } = {},
  ) => {
    const { id } = foundRow(
      await client
        .insert(tables.teamsTrainings)
        .values({ state: "ready", title, ...attrs })
        .returning(),
    );

    await client
      .insert(tables.teamsEditions)
      .values({ courseId: refunds.courseId, language: "en", readyAt: DAY, trainingId: id });

    return id;
  };

  const rehearse = (title: string, attrs: { isOpen?: boolean; state?: "draft" | "ready" } = {}) =>
    client
      .insert(tables.teamsSituations)
      .values({
        channels: ["chat"],
        language: "en",
        page: sofaArrivedTorn.page,
        state: "ready",
        title,
        ...attrs,
      })
      .returning()
      .then(foundRow);

  const [given, givenPractice] = await Promise.all([
    teach("Zephyr given"),
    rehearse("Zephyr given call"),
    teach("Zephyr for all", { isOpen: true }),
    teach("Zephyr draft", { state: "draft" }),
    teach("Zephyr law", { cardId: "zephyr-law" }),
    teach("Zephyr retired", { isOpen: true, state: "retired" }),
    rehearse("Zephyr call for all", { isOpen: true }),
    rehearse("Zephyr draft call", { isOpen: true, state: "draft" }),
    db.insert(tables.brandDocuments).values(
      [
        { archivedAt: null, title: "Zephyr handbook" },
        { archivedAt: DAY, title: "Zephyr old handbook" },
      ].map((document) => ({
        ...document,
        audience: "team" as const,
        organizationId,
        origin: "site" as const,
        state: "ready" as const,
        url: `https://finch.example/${randomUUID()}`,
      })),
    ),
    client
      .insert(tables.teamsProofs)
      .values({
        code: randomUUID(),
        doneOn: DAY,
        personId: people.nina.id,
        personName: "Nina Park",
        source: "here",
        title: "Zephyr certificate",
      })
      .returning()
      .then(foundRow),
  ]);

  const giveNina = async (thing: { kind: "situation" | "training" } & Record<string, unknown>) => {
    const { id: assignmentId } = foundRow(
      await client
        .insert(tables.teamsAssignments)
        .values({ dueOn: FAR, givenById: people.maya.id, ...thing })
        .returning(),
    );

    await client
      .insert(tables.teamsWorks)
      .values({ assignmentId, dueOn: FAR, personId: people.nina.id, ...thing });
  };

  await giveNina({ kind: "training", trainingId: given });
  await giveNina({ kind: "situation", situationId: givenPractice.id });
}

const toTitles = (rows: readonly { title: string }[]) => rows.map(({ title }) => title);

const toWorks = (rows: CompanySearch["practices"]) =>
  rows.map(({ isMade, title, workId }) => {
    const mine = workId ? "to do" : "to take";
    return `${title}, ${isMade ? "to make" : mine}`;
  });

function toNames(found: CompanySearch | null) {
  return (
    found && {
      certificates: toTitles(found.certificates),
      courses: toWorks(found.courses),
      documents: toTitles(found.documents),
      people: found.people.map(({ name }) => name),
      practices: toWorks(found.practices),
      required: toTitles(found.required),
    }
  );
}

const NOTHING = {
  certificates: [],
  courses: [],
  documents: [],
  people: [],
  practices: [],
  required: [],
};

const FOR_ALL = {
  ...NOTHING,
  courses: ["Zephyr for all, to take"],
  practices: ["Zephyr call for all, to take"],
};

const MADE = {
  documents: ["Zephyr handbook"],
  practices: [
    "Zephyr call for all, to make",
    "Zephyr draft call, to make",
    "Zephyr given call, to make",
  ],
};

const EVERYTHING = {
  ...NOTHING,
  ...MADE,
  courses: ["Zephyr draft, to make", "Zephyr for all, to make", "Zephyr given, to make"],
  people: ["Zéphyr Support", "Zéphyr Warehouse"],
  required: ["Zephyr law"],
};

const FINDS = {
  carla: FOR_ALL,
  elena: { ...FOR_ALL, people: ["Zéphyr Warehouse"] },
  former: null,
  leo: { ...FOR_ALL, people: ["Zéphyr Support"] },
  marcus: FOR_ALL,
  maya: EVERYTHING,
  nina: {
    ...NOTHING,
    certificates: ["Zephyr certificate"],
    courses: ["Zephyr given, to do", "Zephyr for all, to take"],
    practices: ["Zephyr given call, to do", "Zephyr call for all, to take"],
  },
  noah: FOR_ALL,
  priya: FOR_ALL,
  victor: EVERYTHING,
  waiting: null,
  writer: {
    ...NOTHING,
    ...MADE,
    courses: [
      "Zephyr draft, to make",
      "Zephyr for all, to make",
      "Zephyr given, to make",
      "Zephyr law, to make",
    ],
  },
} satisfies Record<Persona, ReturnType<typeof toNames>>;

describe(searchCompany, () => {
  let world: TeamsWorld;
  let stranger: TeamsWorld;

  const find = async (persona: Persona, search: string, company = world) =>
    toNames(await world.as(persona, () => searchCompany({ company: company.address, search })));

  beforeAll(async () => {
    [world, stranger] = await Promise.all([makeTeamsWorld(), makeTeamsWorld()]);
    await Promise.all([addZephyrs(world), addZephyrs(stranger)]);
  });

  it.each(Object.keys(FINDS) as Persona[])(
    "finds what %s can already open and nothing else",
    async (persona) => {
      await expect(find(persona, "zephyr")).resolves.toStrictEqual(FINDS[persona]);
    },
  );

  it("answers another company like one that isn't there", async () => {
    await expect(find("victor", "zephyr", stranger)).resolves.toBeNull();
  });

  it("keeps a few of each kind, so a common word in one leaves room for the rest", async () => {
    await world.db
      .insert(tables.teamsPeople)
      .values(
        Array.from({ length: 9 }, (_, index) => ({
          approvedAt: DAY,
          email: anEmail(),
          name: `Quill ${index}`,
        })),
      );

    await world.db.insert(tables.teamsTrainings).values({ state: "ready", title: "Quill pens" });

    await expect(find("victor", "quill")).resolves.toStrictEqual({
      ...NOTHING,
      courses: ["Quill pens, to make"],
      people: ["Quill 0", "Quill 1", "Quill 2", "Quill 3", "Quill 4"],
    });
  });
});
