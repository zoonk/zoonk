import "server-only";
import { type TransactionClient, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { readActorName } from "../access/find-allowed";
import { besideSchools } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { writeElsewhere } from "../history/write-elsewhere";
import { lockListed } from "../official-schools/lock-listed";
import { toCountry } from "../official-schools/official-towns";
import { createSchools, toListedSchool } from "../schools/create-schools";
import { holdTownOf, mustBeConfirmed } from "./hold-school";
import { readTownLine } from "./town-line";

/** As many public schools as the largest towns of the lists we have. A town with no list types all of its own. */
export const MOST_SCHOOLS = 2000;
const MAX_NAME = 120;
/** Hundreds of schools at once, each with its organization. */
const TIMEOUT_MS = 30_000;

const placeSchema = z.object({ id: z.string(), name: z.string() });

type Asked = { refusedAt: Date | null; schoolId: string };

type Adding = {
  asks: readonly Asked[];
  names: readonly string[];
  officialSchoolIds: readonly string[];
  town: SchoolFacts;
};

async function takeSchools(
  tx: TransactionClient,
  { asks, names, officialSchoolIds, town }: Adding,
) {
  const lines = await lockListed(tx, officialSchoolIds);

  const isOfCountry = lines.every(({ place }) => toCountry(place) === toCountry(town.place));

  if (lines.length < officialSchoolIds.length || !isOfCountry) {
    return refuse("notFound");
  }

  const confirmed = await tx.query.schools.findMany({
    columns: { id: true },
    where: { confirmedAt: { isNotNull: true }, officialSchoolId: { in: [...officialSchoolIds] } },
  });

  const read = lines.map((line) => {
    const schools = line.schools.map((school) => ({
      ...school,
      isConfirmed: confirmed.some(({ id }) => id === school.id),
    }));

    return { line, ...readTownLine({ asks, schools, townId: town.id }) };
  });

  const here = await tx.query.schools.findMany({
    columns: { name: true },
    where: { parentId: town.id },
  });

  // One picked from the list and typed as well is one.
  const known = new Set([...here, ...lines].map(({ name }) => normalizeString(name)));
  const typed = new Map(names.map((name) => [normalizeString(name), name]));

  const own = { parentId: town.id, timeZone: town.timeZone };

  // A school that was asked for has an empty one here meanwhile, for whoever really runs it.
  const besideAsks = read.filter(({ adds, askId }) => adds && askId !== null);

  await createSchools(
    tx,
    besideAsks.map(({ line }) => ({ ...toListedSchool(line), ...own })),
  );

  const added = [
    ...read
      .filter(({ adds, askId }) => adds && askId === null)
      .map(({ line }) => ({ ...toListedSchool(line), ...own })),
    ...[...typed]
      .filter(([key]) => !known.has(key))
      .map(([, name]) => ({ ...own, kind: "school" as const, name, place: town.place })),
  ];

  const ids = await createSchools(tx, added);

  return {
    added: added.map(({ name }, index) => ({ id: ids[index] ?? "", name })),
    toAsk: read.flatMap(({ askId, line }) => (askId ? [{ id: askId, name: line.name }] : [])),
  };
}

/**
 * A town brings its own schools, from the official list or by name. One nobody opened yet is the town's from here on.
 * One that somebody did is only asked, and until the office lets it in the town reads nothing of it and has an empty
 * one. Sent twice, it changes nothing more. What anybody already has here, a school's own space included, is never
 * taken by this.
 */
export const addTownSchools = defineSchoolChange({
  alsoChanges: ["classes", "roles"],
  area: "schools",
  input: z.strictObject({
    names: z.array(z.string().trim().min(1).max(MAX_NAME)).max(MOST_SCHOOLS),
    officialSchoolIds: z.array(uuidSchema()).max(MOST_SCHOOLS),
    schoolId: uuidSchema(),
  }),
  name: "addTownSchools",
  output: z.object({ added: z.array(placeSchema), asked: z.array(placeSchema) }),
  run: async ({ actor, db, now, school: town }, { names, officialSchoolIds }) => {
    mustBeConfirmed(town);

    // Two of the office who add at once take turns, so a school typed by both is one.
    await holdTownOf(db, town.id);

    const asks = await db.query.schoolTownAsks.findMany({ where: { townId: town.id } });

    const { added, toAsk } = await besideSchools(db, (tx) =>
      takeSchools(tx, { asks, names, officialSchoolIds: [...new Set(officialSchoolIds)], town }),
    );

    const name = await readActorName({ db, personId: actor.personId });

    const written =
      toAsk.length > 0
        ? await db
            .insert(tables.schoolTownAsks)
            .values(
              toAsk.map(({ id }) => ({
                askedAt: now,
                askedByName: name,
                schoolId: id,
                townId: town.id,
              })),
            )
            .onConflictDoNothing()
            .returning({ schoolId: tables.schoolTownAsks.schoolId })
        : [];

    const asked = toAsk.filter(({ id }) => written.some(({ schoolId }) => schoolId === id));

    await besideSchools(db, async (tx) => {
      for (const { id } of asked) {
        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        await writeElsewhere({
          actor: { name, role: actor.role },
          after: { town: town.name },
          area: "roles",
          capability: "askedByTown",
          schoolId: id,
          tx,
        });
      }
    });

    return {
      after: {
        added: added.map((one) => one.name).join(", "),
        asked: asked.map((one) => one.name).join(", "),
      },
      before: { added: "", asked: "" },
      output: { added, asked },
    };
  },
  target: ({ schoolId }) => ({ officeOf: schoolId }),
  timeout: TIMEOUT_MS,
});
