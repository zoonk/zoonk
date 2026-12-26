import "server-only";
import { asc, eq, foundRow, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { findLawCard } from "../../requirements/requirements";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { changeTeams } from "../access/run-teams-capability";
import { systemDb } from "../access/system-db";
import { type TeamsAnswer, notThere, refuse } from "../access/teams-answer";
import {
  droppedListInput,
  findToUndo,
  getUndoEnd,
  listRecent,
  startList,
  startedListOutput,
} from "../joining/_utils/dropped-list";
import { type SentList, readSentRows } from "../joining/list/read-sent-rows";
import { findEveryRow } from "../people/_utils/every-row";
import { getCompanyDay } from "../required/_utils/today";
import { dropUnbegun } from "../work/_utils/drop-unbegun";
import { lockPeople } from "../work/_utils/lock-people";
import { giveMissing } from "../work/give-missing";
import { addOutsideProofs } from "./_utils/outside-proof";
import { type NamedTraining } from "./past/find-likeliest";
import { planPast } from "./past/plan-past";
import { readPast } from "./past/read-past";

const daySchema = z.iso.date();

const lineSchema = z.object({
  doneOn: daySchema.nullable(),
  email: z.string().nullable(),
  name: z.string(),
  number: z.string().nullable(),
  row: z.int(),
  teacher: z.string().nullable(),
  training: z.string().nullable(),
  validUntil: daySchema.nullable(),
});

/** Told apart from a certificate somebody sent, which is in the same column. */
const listSchema = z.object({ kind: z.literal("list"), lines: z.array(lineSchema) });

async function findList(db: PeopleDb, listId: string) {
  const list = await db.query.teamsImports.findFirst({ where: { id: listId, kind: "proofs" } });
  const read = listSchema.safeParse(list?.rows);
  return list && read.success ? { lines: read.data.lines, list } : null;
}

async function readPlaces(db: PeopleDb): Promise<NamedTraining[]> {
  const trainings = await db.query.teamsTrainings.findMany({
    orderBy: (row) => [asc(row.title), asc(row.id)],
    where: { state: { ne: "retired" } },
  });

  return trainings.map(({ cardId, id, title }) => ({
    id,
    words: [title, ...Object.values((cardId && findLawCard(cardId)?.name) || {})],
  }));
}

async function readPeople(db: PeopleDb) {
  return db.query.teamsPeople.findMany({
    columns: { email: true, id: true, name: true, number: true },
    where: { approvedAt: { isNotNull: true }, leftOn: { isNull: true } },
  });
}

const startPastTraining = defineTeamsChange({
  input: droppedListInput,
  name: "startPastTraining",
  needs: "runs",
  output: startedListOutput,
  reach: "people",
  run: async ({ db, now }, { fileName, rows }) => {
    const { country, timeZone } = foundRow(
      await db.query.teamsCompanies.findFirst({ columns: { country: true, timeZone: true } }),
    );

    const today = toIsoDay(getCompanyDay({ timeZone }, now));
    const lines = readPast(rows, { country, today });

    if (!lines?.length) {
      return refuse("nobodyFound");
    }

    if (lines.every(({ doneOn }) => !doneOn)) {
      return refuse("noDays");
    }

    return startList(db, {
      fileName,
      kind: "proofs",
      lines: lines.length,
      rows: { kind: "list", lines },
    });
  },
  tool: false,
});

/**
 * The file itself isn't kept.
 * copied-on-purpose: each kind of list starts with a change of its own, whose answer has its own type.
 */
export async function readPastFrom({
  company,
  list,
}: {
  company: string;
  list: SentList;
}): Promise<TeamsAnswer<{ id: string }>> {
  const rows = await readSentRows({ company, list });

  return rows.status === "ready"
    ? changeTeams(startPastTraining, {
        company,
        input: { fileName: list.fileName, rows: rows.data },
      })
    : rows;
}

const doubtSchema = z.object({
  id: z.string(),
  listed: z.string(),
  person: z.object({ id: uuidSchema(), name: z.string() }),
});

export const readPastTraining = defineTeamsRead({
  input: z.strictObject({ listId: uuidSchema() }),
  name: "readPastTraining",
  needs: "runs",
  output: z.object({
    canUndo: z.boolean(),
    doubts: z.array(doubtSchema),
    fileName: z.string().nullable(),
    id: uuidSchema(),
    isAdded: z.boolean(),
    kinds: z.array(
      z.object({
        from: daySchema.nullable(),
        key: z.string(),
        people: z.int().nonnegative(),
        suggestedId: uuidSchema().nullable(),
        title: z.string().nullable(),
        until: daySchema.nullable(),
      }),
    ),
    strangers: z.array(z.string()),
    trainings: z.array(z.object({ id: uuidSchema(), title: z.string() })),
    withoutDay: z.array(z.string()),
  }),
  reach: "people",
  run: async ({ db, now }, { listId }) => {
    const found = await findList(db, listId);

    if (!found) {
      return notThere();
    }

    const [people, places] = await Promise.all([readPeople(db), readPlaces(db)]);
    const plan = planPast({ lines: found.lines, people, places });
    const { appliedAt, fileName, undoneAt } = found.list;

    return {
      ...plan,
      canUndo: appliedAt !== null && !undoneAt && getUndoEnd(appliedAt) > now,
      fileName,
      id: listId,
      isAdded: appliedAt !== null,
      trainings: places.map(({ id, words }) => ({ id, title: words[0] ?? "" })),
    };
  },
  tool: false,
});

export const listPastLists = defineTeamsRead({
  input: z.strictObject({}),
  name: "listPastLists",
  needs: "runs",
  output: z.array(
    z.object({
      addedAt: z.date(),
      fileName: z.string().nullable(),
      id: uuidSchema(),
      records: z.int().positive(),
    }),
  ),
  reach: "people",
  run: async ({ db, now }) => {
    const recent = await listRecent(db, { kind: "proofs", now });
    const lists = recent.filter(({ undoneAt }) => !undoneAt);

    const counts = await db.$groups(
      tables.teamsProofs,
      { by: ["importId"] },
      matching.teamsProofs({ correctedBy: false, importId: { in: lists.map(({ id }) => id) } }),
    );

    const recordsOf = new Map(counts.map(({ count, importId }) => [importId, count]));

    return lists.flatMap(({ appliedAt, fileName, id }) => {
      const records = recordsOf.get(id);
      return appliedAt && records ? [{ addedAt: appliedAt, fileName, id, records }] : [];
    });
  },
  tool: false,
});

export const addPastTraining = defineTeamsChange({
  input: z.strictObject({
    /** One left out isn't the same person, and that line stays out. */
    answers: z.record(z.string(), z.boolean()).default({}),
    listId: uuidSchema(),
    /** By each kind's key, the training it counts for. Null keeps it under its own name. Left out, it isn't added. */
    places: z.record(z.string(), uuidSchema().nullable()),
  }),
  name: "addPastTraining",
  needs: "runs",
  output: z.object({ added: z.int().nonnegative() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { answers, listId, places }) => {
    const found = await findList(db, listId);

    if (!found) {
      return notThere();
    }

    // Claimed first, so two presses at once add it once.
    const count =
      (
        await db
          .update(tables.teamsImports)
          .set({ appliedAt: now })
          .where(matching.teamsImports({ appliedAt: { isNull: true }, id: listId }))
      ).rowCount ?? 0;

    if (count === 0) {
      return refuse("alreadyAdded");
    }

    const [people, known] = await Promise.all([readPeople(db), readPlaces(db)]);
    const ids = new Set(known.map(({ id }) => id));

    if (Object.values(places).some((id) => id !== null && !ids.has(id))) {
      return notThere();
    }

    const plan = planPast({ answers, lines: found.lines, people, places: known });
    const { fileName } = found.list;

    const proofs = plan.found.flatMap(({ key, line, personId }) => {
      const trainingId = places[key];

      return trainingId === undefined || !line.doneOn
        ? []
        : [
            {
              doneOn: new Date(line.doneOn),
              fileName,
              personId,
              taughtBy: line.teacher,
              title: line.training ?? fileName ?? "",
              trainingId,
              validUntil: line.validUntil ? new Date(line.validUntil) : null,
            },
          ];
    });

    const added = await addOutsideProofs(tx, {
      confirmedBy: actor.name,
      importId: listId,
      now,
      organizationId: actor.organizationId,
      proofs,
      source: "beforeZoonk",
    });

    return { aboutId: listId, after: { added, fileName }, before: null, output: { added } };
  },
  tool: false,
});

/** Only in its first 30 days. After that what it proved is kept like any other. */
export const undoPastTraining = defineTeamsChange({
  input: z.strictObject({ listId: uuidSchema() }),
  // copied-on-purpose: each says for itself who may ask, what it takes and what it answers.
  name: "undoPastTraining",
  needs: "runs",
  output: z.object({ removed: z.int().nonnegative() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { listId }) => {
    const list = await findToUndo(db, { kind: "proofs", listId, now });

    const { organizationId } = actor;
    const system = systemDb(tx, organizationId);

    const proofs = await db.query.teamsProofs.findMany({
      columns: { personId: true, trainingId: true },
      where: { correctedBy: false, importId: listId },
    });

    const personIds = await findEveryRow(
      db,
      proofs.map(({ personId }) => personId),
    );

    await system.delete(tables.teamsProofs).where(eq(tables.teamsProofs.importId, listId));

    await db
      .update(tables.teamsImports)
      .set({ rows: null, undoneAt: now })
      .where(eq(tables.teamsImports.id, listId));

    await lockPeople(tx, { organizationId, personIds });

    await Promise.all(
      [...Map.groupBy(proofs, ({ trainingId }) => trainingId)].map(async ([trainingId, theirs]) => {
        if (trainingId) {
          const whose = await findEveryRow(
            db,
            theirs.map(({ personId }) => personId),
          );

          await dropUnbegun(system, { personIds: whose, trainingId });
        }
      }),
    );

    await giveMissing(tx, { now, organizationId, personIds });

    return {
      aboutId: listId,
      after: null,
      before: { added: proofs.length, fileName: list.fileName },
      output: { removed: proofs.length },
    };
  },
  tool: false,
});
