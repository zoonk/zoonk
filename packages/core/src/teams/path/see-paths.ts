import "server-only";
import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { systemDb } from "../access/system-db";
import { notThere } from "../access/teams-answer";
import { byName } from "../people/_utils/by-name";
import { readToday } from "../people/_utils/read-today";
import { measureCourses } from "../trainings/list-trainings";
import { readRows } from "./_utils/month-rows";
import { type Giving, findWhoIsInIt, readGivings } from "./_utils/path-givings";
import { type SavedRow, pathThingSchema } from "./path-contract";

const namedSchema = z.object({ id: uuidSchema(), name: z.string() });

const givenToSchema = z.object({ everyone: z.boolean(), groups: z.array(namedSchema) });

export const describedThingSchema = z.object({
  isRequired: z.boolean(),
  /** Of a course. */
  lessons: z.int().nullable(),
  /** The course's or the practice's. Null while nobody picked one, or it isn't there anymore. */
  picked: z.string().nullable(),
  thing: pathThingSchema,
  /** Whoever a row names by name, while they're there. */
  whoName: z.string().nullable(),
});

const rowSchema = describedThingSchema.extend({ id: uuidSchema() });

async function readGivenTo(
  db: CompanyDb,
  givings: readonly { giving: Giving }[],
): Promise<z.output<typeof givenToSchema>> {
  const live = givings.map(({ giving }) => giving).filter(({ whoeverJoins }) => whoeverJoins);

  const groups = await db.teamsGroup.findMany({
    select: { id: true, name: true },
    where: { id: { in: live.flatMap(({ groupIds }) => groupIds) } },
  });

  return { everyone: live.some(({ forEveryone }) => forEveryone), groups: groups.toSorted(byName) };
}

function idsOf(rows: readonly Pick<SavedRow, "thing">[]) {
  return {
    people: rows.flatMap(({ thing }) =>
      "who" in thing && thing.who?.kind === "person" ? thing.who.personId : [],
    ),
    situations: rows.flatMap(({ thing }) =>
      thing.kind === "practice" ? (thing.situationId ?? []) : [],
    ),
    trainings: rows.flatMap(({ thing }) =>
      thing.kind === "learn" ? (thing.trainingId ?? []) : [],
    ),
  };
}

export async function describeRows<Row extends Pick<SavedRow, "thing">>(
  db: CompanyDb,
  rows: readonly Row[],
): Promise<(Row & z.output<typeof describedThingSchema>)[]> {
  const ids = idsOf(rows);

  const [trainings, situations, people] = await Promise.all([
    db.teamsTraining.findMany({
      include: { editions: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 1 } },
      where: { id: { in: ids.trainings } },
    }),
    db.teamsSituation.findMany({ where: { id: { in: ids.situations } } }),
    db.names.findMany({ where: { id: { in: ids.people } } }),
  ]);

  const sizes = await measureCourses(
    prisma,
    trainings.flatMap(({ editions }) => editions),
  );

  return rows.map((row) => {
    const { thing } = row;

    const training =
      thing.kind === "learn" ? trainings.find((one) => one.id === thing.trainingId) : undefined;

    const situation =
      thing.kind === "practice"
        ? situations.find((one) => one.id === thing.situationId)
        : undefined;

    const who = "who" in thing && thing.who?.kind === "person" ? thing.who.personId : null;

    return {
      ...row,
      isRequired: Boolean(training?.cardId),
      lessons: sizes.get(training?.editions[0]?.courseId ?? "")?.lessons ?? null,
      picked: training?.title ?? situation?.title ?? null,
      whoName: people.find((person) => person.id === who)?.name ?? null,
    };
  });
}

/** Every first month the company has, and who gets each. */
export const listPaths = defineTeamsRead({
  input: z.strictObject({}),
  name: "listPaths",
  needs: "writes",
  output: z.array(
    z.object({ givenTo: givenToSchema, id: uuidSchema(), rows: z.int(), title: z.string() }),
  ),
  reach: "company",
  run: async ({ actor: { organizationId }, db }) => {
    const paths = await db.teamsPath.findMany({ orderBy: [{ title: "asc" }, { id: "asc" }] });
    const system = systemDb(prisma, organizationId);

    return Promise.all(
      paths.map(async (path) => ({
        givenTo: await readGivenTo(db, await readGivings(system, path)),
        id: path.id,
        rows: readRows(path).length,
        title: path.title,
      })),
    );
  },
  tool: false,
});

/** The month on one page, for whoever writes it. */
export const seePath = defineTeamsRead({
  input: z.strictObject({ pathId: uuidSchema() }),
  name: "seePath",
  needs: "writes",
  output: z.object({
    givenTo: givenToSchema,
    id: uuidSchema(),
    /** Whether anybody was ever given it. */
    isGiven: z.boolean(),
    /** Who's in it now, whom a change reaches. */
    people: z.int(),
    rows: z.array(rowSchema),
    title: z.string(),
    today: z.date(),
  }),
  reach: "company",
  run: async ({ actor: { organizationId }, db, now }, { pathId }) => {
    const path = await db.teamsPath.findFirst({ where: { id: pathId } });

    if (!path) {
      return notThere();
    }

    const system = systemDb(prisma, organizationId);
    const { today } = await readToday(db, now);

    const [givings, { inIt }, rows, given] = await Promise.all([
      readGivings(system, path),
      findWhoIsInIt(system, { pathId, today }),
      describeRows(db, readRows(path)),
      db.teamsAssignment.count({ where: { pathId } }),
    ]);

    return {
      givenTo: await readGivenTo(db, givings),
      id: path.id,
      isGiven: given > 0,
      people: inIt.length,
      rows,
      title: path.title,
      today,
    };
  },
  tool: false,
});
