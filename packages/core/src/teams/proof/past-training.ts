import "server-only";
import { DbNull } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { findLawCard } from "../../requirements/requirements";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { changeTeams } from "../access/run-teams-capability";
import { systemDb } from "../access/system-db";
import { type TeamsAnswer, notThere, refuse } from "../access/teams-answer";
import {
  MAX_CELL,
  MAX_COLUMNS,
  MAX_FILE_NAME,
  MAX_ROWS,
  UNDO_DAYS,
} from "../joining/_utils/list-contract";
import { type SentList, readSentRows } from "../joining/list/read-sent-rows";
import { giveMissing } from "../work/give-missing";
import { addOutsideProofs } from "./_utils/outside-proof";
import { type PastPlace, planPast } from "./past/plan-past";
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

/** How a list of past training is told apart from a certificate somebody sent, in the same column. */
const listSchema = z.object({ kind: z.literal("list"), lines: z.array(lineSchema) });

async function findList(db: PeopleDb, listId: string) {
  const list = await db.teamsImport.findFirst({ where: { id: listId, kind: "proofs" } });
  const read = listSchema.safeParse(list?.rows);
  return list && read.success ? { lines: read.data.lines, list } : null;
}

/** Everything on the company's list a past training can count for, by all the names it goes by. */
async function readPlaces(db: PeopleDb): Promise<PastPlace[]> {
  const trainings = await db.teamsTraining.findMany({
    orderBy: [{ title: "asc" }, { id: "asc" }],
    where: { state: { not: "retired" } },
  });

  return trainings.map(({ cardId, id, title }) => ({
    id,
    words: [title, ...Object.values((cardId && findLawCard(cardId)?.name) || {})],
  }));
}

async function readPeople(db: PeopleDb) {
  return db.teamsPerson.findMany({
    select: { email: true, id: true, name: true, number: true },
    where: { approvedAt: { not: null }, leftOn: null },
  });
}

/** Keeps a list of what people did before Zoonk, as code read it. Nothing counts until somebody adds it. */
const startPastTraining = defineTeamsChange({
  input: z.strictObject({
    fileName: z.string().trim().max(MAX_FILE_NAME).nullable(),
    rows: z.array(z.array(z.string().max(MAX_CELL)).max(MAX_COLUMNS)).max(MAX_ROWS),
  }),
  name: "startPastTraining",
  needs: "runs",
  output: z.object({ id: uuidSchema() }),
  reach: "people",
  run: async ({ db }, { fileName, rows }) => {
    const { country } = await db.teamsCompany.findFirstOrThrow({ select: { country: true } });
    const lines = readPast(rows, { country });

    if (!lines?.length) {
      return refuse("nobodyFound");
    }

    if (lines.every(({ doneOn }) => !doneOn)) {
      return refuse("noDays");
    }

    const list = await db.teamsImport.create({
      data: { fileName, kind: "proofs", rows: { kind: "list", lines } },
    });

    return {
      aboutId: list.id,
      after: { fileName, lines: lines.length },
      before: null,
      output: { id: list.id },
    };
  },
  tool: false,
});

/** Reads a list of what people were taught before, as somebody dropped or pasted it. The file itself isn't kept. */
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

/** What a list would add: where each training goes, and only the doubts about who's who. */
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
    /** Names on the list, left out: they aren't at the company here. */
    strangers: z.array(z.string()),
    trainings: z.array(z.object({ id: uuidSchema(), title: z.string() })),
    /** The same, with no day we could read. */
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
      canUndo: appliedAt !== null && !undoneAt && isInTime(appliedAt, now),
      fileName,
      id: listId,
      isAdded: appliedAt !== null,
      trainings: places.map(({ id, words }) => ({ id, title: words[0] ?? "" })),
    };
  },
  tool: false,
});

function isInTime(appliedAt: Date, now: Date): boolean {
  return now.getTime() - appliedAt.getTime() < UNDO_DAYS * MS_PER_DAY;
}

/** The lists that can still be taken back, the newest first, so one that was wrong is found again. */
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
    const lists = await db.teamsImport.findMany({
      orderBy: [{ appliedAt: "desc" }, { id: "desc" }],
      where: {
        appliedAt: { gt: new Date(now.getTime() - UNDO_DAYS * MS_PER_DAY) },
        kind: "proofs",
        undoneAt: null,
      },
    });

    const counts = await db.teamsProof.groupBy({
      _count: true,
      by: ["importId"],
      where: { importId: { in: lists.map(({ id }) => id) } },
    });

    const recordsOf = new Map(counts.map(({ _count, importId }) => [importId, _count]));

    return lists.flatMap(({ appliedAt, fileName, id }) => {
      const records = recordsOf.get(id);
      return appliedAt && records ? [{ addedAt: appliedAt, fileName, id, records }] : [];
    });
  },
  tool: false,
});

/** Adds them, each marked as from before with the file it came from. */
export const addPastTraining = defineTeamsChange({
  input: z.strictObject({
    /** The answer to each doubt. One left out isn't the same person, and that line stays out. */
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
    const { count } = await db.teamsImport.updateMany({
      data: { appliedAt: now },
      where: { appliedAt: null, id: listId },
    });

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

/** Takes a whole list back, in its first 30 days. After that what it proved is kept like any other. */
export const undoPastTraining = defineTeamsChange({
  input: z.strictObject({ listId: uuidSchema() }),
  name: "undoPastTraining",
  needs: "runs",
  output: z.object({ removed: z.int().nonnegative() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { listId }) => {
    const list = await db.teamsImport.findFirst({ where: { id: listId, kind: "proofs" } });

    if (!list?.appliedAt) {
      return notThere();
    }

    if (list.undoneAt || !isInTime(list.appliedAt, now)) {
      return refuse("tooLate");
    }

    const { organizationId } = actor;

    const proofs = await db.teamsProof.findMany({
      select: { personId: true },
      where: { importId: listId },
    });

    const { count } = await systemDb(tx, organizationId).teamsProof.deleteMany({
      where: { importId: listId },
    });

    await db.teamsImport.updateMany({
      data: { rows: DbNull, undoneAt: now },
      where: { id: listId },
    });

    await giveMissing(tx, {
      now,
      organizationId,
      personIds: proofs.map(({ personId }) => personId),
    });

    return {
      aboutId: listId,
      after: null,
      before: { added: count, fileName: list.fileName },
      output: { removed: count },
    };
  },
  tool: false,
});
