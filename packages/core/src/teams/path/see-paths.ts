import { asc, db, eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import "server-only";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { systemDb } from "../access/system-db";
import { notThere } from "../access/teams-answer";
import { byName } from "../people/_utils/by-name";
import { readToday } from "../people/_utils/read-today";
import { readPictures } from "../pictures/read-pictures";
import { EDITIONS_IN_ORDER } from "../trainings/in-order";
import { measureCourses } from "../trainings/list-trainings";
import { readRows } from "./_utils/month-rows";
import { type Giving, findWhoIsInIt, readGivings } from "./_utils/path-givings";
import { type SavedRow, pathThingSchema } from "./path-contract";

const namedSchema = z.object({ id: uuidSchema(), name: z.string() });

const givenToSchema = z.object({ everyone: z.boolean(), groups: z.array(namedSchema) });

export const describedThingSchema = z.object({
  isRequired: z.boolean(),
  lessons: z.int().nullable(),
  picked: z.string().nullable(),
  picture: lessonIconSchema.nullable(),
  thing: pathThingSchema,
  whoName: z.string().nullable(),
});

const rowSchema = describedThingSchema.extend({ id: uuidSchema() });

async function readGivenTo(
  client: CompanyDb,
  givings: readonly { giving: Giving }[],
): Promise<z.output<typeof givenToSchema>> {
  const live = givings.map(({ giving }) => giving).filter(({ whoeverJoins }) => whoeverJoins);

  const groups = await client.query.teamsGroups.findMany({
    columns: { id: true, name: true },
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
  client: CompanyDb,
  rows: readonly Row[],
): Promise<(Row & z.output<typeof describedThingSchema>)[]> {
  const ids = idsOf(rows);

  const [trainings, situations, people] = await Promise.all([
    client.query.teamsTrainings.findMany({
      where: { id: { in: ids.trainings } },
      with: { editions: { ...EDITIONS_IN_ORDER, limit: 1 } },
    }),
    client.query.teamsSituations.findMany({ where: { id: { in: [...ids.situations] } } }),
    client.names.findMany({ where: { id: { in: ids.people } } }),
  ]);

  const sizes = await measureCourses(
    db,
    trainings.flatMap(({ editions }) => editions),
  );

  const pictureOf = await readPictures([...trainings, ...situations]);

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
      lessons: sizes.get(training?.editions[0]?.courseId ?? "") ?? null,
      picked: training?.title ?? situation?.title ?? null,
      picture: pictureOf(training, situation),
      whoName: people.find((person) => person.id === who)?.name ?? null,
    };
  });
}

export const listPaths = defineTeamsRead({
  input: z.strictObject({}),
  name: "listPaths",
  needs: "writes",
  output: z.array(
    z.object({ givenTo: givenToSchema, id: uuidSchema(), rows: z.int(), title: z.string() }),
  ),
  reach: "company",
  run: async ({ actor: { organizationId }, db: client }) => {
    const paths = await client.query.teamsPaths.findMany({
      orderBy: (row) => [asc(row.title), asc(row.id)],
    });

    const system = systemDb(db, organizationId);

    return Promise.all(
      paths.map(async (path) => ({
        givenTo: await readGivenTo(client, await readGivings(system, path)),
        id: path.id,
        rows: readRows(path).length,
        title: path.title,
      })),
    );
  },
  tool: false,
});

export const seePath = defineTeamsRead({
  input: z.strictObject({ pathId: uuidSchema() }),
  name: "seePath",
  needs: "writes",
  output: z.object({
    givenTo: givenToSchema,
    id: uuidSchema(),
    isGiven: z.boolean(),
    people: z.int(),
    rows: z.array(rowSchema),
    title: z.string(),
    today: z.date(),
  }),
  reach: "company",
  run: async ({ actor: { organizationId }, db: client, now }, { pathId }) => {
    const path = await client.query.teamsPaths.findFirst({ where: { id: pathId } });

    if (!path) {
      return notThere();
    }

    const system = systemDb(db, organizationId);
    const { today } = await readToday(client, now);

    const [givings, inIt, rows, given] = await Promise.all([
      readGivings(system, path),
      findWhoIsInIt(system, { pathId, today }),
      describeRows(client, readRows(path)),
      client.$count(tables.teamsAssignments, eq(tables.teamsAssignments.pathId, pathId)),
    ]);

    return {
      givenTo: await readGivenTo(client, givings),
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
