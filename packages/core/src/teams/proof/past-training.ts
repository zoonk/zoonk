import "server-only";
import { asc, desc, eq, foundRow, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { normalizeString } from "@zoonk/utils/string";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { findLawCard } from "../../requirements/requirements";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { changeTeams } from "../access/run-teams-capability";
import { type TeamsAnswer, notThere, refuse } from "../access/teams-answer";
import {
  droppedListInput,
  getUndoEnd,
  listRecent,
  startList,
  startedListOutput,
} from "../joining/_utils/dropped-list";
import { readPeopleSheets } from "../joining/list/read-people-sheets";
import { type SentList, readSentRows } from "../joining/list/read-sent-rows";
import { getCompanyDay } from "../required/_utils/today";
import { addOutsideProofs } from "./_utils/outside-proof";
import { type NamedTraining } from "./past/find-likeliest";
import { planPast } from "./past/plan-past";
import { readPast } from "./past/read-past";

const daySchema = z.iso.date();

const lineSchema = z.object({
  doneOn: daySchema.nullable(),
  email: z.string().nullable(),
  isTaken: z.boolean(),
  name: z.string(),
  number: z.string().nullable(),
  teacher: z.string().nullable(),
  training: z.string().nullable(),
  unclear: z.string().nullable(),
  validUntil: daySchema.nullable(),
});

/** Told apart from a certificate somebody sent, which is in the same column. */
const listSchema = z.object({
  /** Somebody keeps it for when its people are there. */
  isKept: z.boolean().default(false),
  kind: z.literal("list"),
  lines: z.array(lineSchema),
  unread: z.array(z.string()),
});

async function findList(db: PeopleDb, listId: string) {
  const list = await db.query.teamsImports.findFirst({ where: { id: listId, kind: "proofs" } });
  const read = listSchema.safeParse(list?.rows);
  return list && read.success ? { ...read.data, list } : null;
}

async function readToday(db: PeopleDb, now: Date): Promise<string> {
  const company = foundRow(
    await db.query.teamsCompanies.findFirst({ columns: { timeZone: true } }),
  );

  return toIsoDay(getCompanyDay(company, now));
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
  run: async ({ db, now }, { fileName, sheets }) => {
    const [{ country }, today] = await Promise.all([
      db.query.teamsCompanies.findFirst({ columns: { country: true } }).then(foundRow),
      readToday(db, now),
    ]);

    const read = readPast(sheets, { country, today });

    if (!read) {
      return refuse("nobodyFound");
    }

    const { lines } = read;

    if (lines.every(({ doneOn, isTaken }) => !doneOn && !isTaken)) {
      return refuse("noDays");
    }

    return startList(db, {
      fileName,
      kind: "proofs",
      lines: lines.length,
      rows: { kind: "list", ...read },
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
        input: { fileName: list.fileName, sheets: rows.data },
      })
    : rows;
}

const takerSchema = z.object({
  doneOn: daySchema.nullable(),
  doubt: z.string().nullable(),
  line: z.int(),
  name: z.string(),
  validUntil: daySchema.nullable(),
});

const kindSchema = z.object({
  key: z.string(),
  suggestedId: uuidSchema().nullable(),
  takers: z.array(takerSchema),
  title: z.string().nullable(),
});

const withoutDaySchema = z.object({
  name: z.string(),
  training: z.string().nullable(),
  written: z.string().nullable(),
});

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
    isKept: z.boolean(),
    kinds: z.array(kindSchema),
    strangers: z.array(z.string()),
    today: daySchema,
    trainings: z.array(z.object({ id: uuidSchema(), title: z.string() })),
    unread: z.array(z.string()),
    withoutDay: z.array(withoutDaySchema),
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
      isKept: found.isKept,
      today: await readToday(db, now),
      trainings: places.map(({ id, words }) => ({ id, title: words[0] ?? "" })),
      unread: found.unread,
    };
  },
  tool: false,
});

export const listPastLists = defineTeamsRead({
  input: z.strictObject({}),
  name: "listPastLists",
  needs: "runs",
  output: z.object({
    added: z.array(
      z.object({
        addedAt: z.date(),
        fileName: z.string().nullable(),
        id: uuidSchema(),
        records: z.int().positive(),
      }),
    ),
    /** Kept until their people are there. */
    waiting: z.array(
      z.object({ fileName: z.string().nullable(), id: uuidSchema(), people: z.int().positive() }),
    ),
  }),
  reach: "people",
  run: async ({ db, now }) => {
    const [recent, waits] = await Promise.all([
      listRecent(db, { kind: "proofs", now }),
      db.query.teamsImports.findMany({
        orderBy: (row) => [desc(row.createdAt), desc(row.id)],
        where: { appliedAt: { isNull: true }, kind: "proofs", undoneAt: { isNull: true } },
      }),
    ]);

    const lists = recent.filter(({ undoneAt }) => !undoneAt);

    const counts = await db.$groups(
      tables.teamsProofs,
      { by: ["importId"] },
      matching.teamsProofs({ correctedBy: false, importId: { in: lists.map(({ id }) => id) } }),
    );

    const recordsOf = new Map(counts.map(({ count, importId }) => [importId, count]));

    return {
      added: lists.flatMap(({ appliedAt, fileName, id }) => {
        const records = recordsOf.get(id);
        return appliedAt && records ? [{ addedAt: appliedAt, fileName, id, records }] : [];
      }),
      waiting: waits.flatMap(({ fileName, id, rows }) => {
        const { data } = listSchema.safeParse(rows);
        const people = new Set(data?.lines.map(({ name }) => normalizeString(name))).size;
        return data?.isKept && people > 0 ? [{ fileName, id, people }] : [];
      }),
    };
  },
  tool: false,
});

/** Whoever a list names that the company doesn't have, as a list of people to add like any other. */
export const startStrangers = defineTeamsChange({
  input: z.strictObject({ listId: uuidSchema() }),
  name: "startStrangers",
  needs: "runs",
  output: startedListOutput,
  reach: "people",
  run: async ({ db, now }, { listId }) => {
    const found = await findList(db, listId);

    if (!found) {
      return notThere();
    }

    const [{ country }, people] = await Promise.all([
      db.query.teamsCompanies.findFirst({ columns: { country: true } }).then(foundRow),
      readPeople(db),
    ]);

    const { strangerPlaces } = planPast({ lines: found.lines, people, places: [] });
    const lines = strangerPlaces.flatMap((place) => found.lines[place] ?? []);

    // One row for each, however many trainings they have.
    const rows = new Map(
      lines.map(({ email, name, number }) => [
        [normalizeString(name), email, number].join("|"),
        [name, email ?? "", number ?? ""],
      ]),
    );

    const listed = readPeopleSheets(
      [{ name: null, rows: [["Name", "Email", "Employee number"], ...rows.values()] }],
      { country, teams: [], today: new Date(await readToday(db, now)) },
    );

    return listed.length > 0
      ? startList(db, { fileName: null, kind: "people", lines: listed.length, rows: listed })
      : refuse("nobodyFound");
  },
  tool: false,
});

/** A list that was read and not added, for when its people are there. Not kept anymore, it goes. */
export const keepPastList = defineTeamsChange({
  input: z.strictObject({ isKept: z.boolean(), listId: uuidSchema() }),
  name: "keepPastList",
  needs: "runs",
  output: z.object({ id: uuidSchema() }),
  reach: "people",
  run: async ({ db }, { isKept, listId }) => {
    const found = await findList(db, listId);

    if (!found) {
      return notThere();
    }

    const { lines, unread } = found;
    const waiting = matching.teamsImports({ appliedAt: { isNull: true }, id: listId });
    const rows = { isKept: true, kind: "list", lines, unread };

    const count =
      (
        await (isKept
          ? db.update(tables.teamsImports).set({ rows }).where(waiting)
          : db.delete(tables.teamsImports).where(waiting))
      ).rowCount ?? 0;

    return count > 0
      ? { aboutId: listId, after: null, before: null, output: { id: listId } }
      : refuse("alreadyAdded");
  },
  tool: false,
});

export const addPastTraining = defineTeamsChange({
  input: z.strictObject({
    /** One left out isn't the same person, and that line stays out. */
    answers: z.record(z.string(), z.boolean()).default({}),
    /** By each kind's key, the day of whoever the list only ticks. Without one, they aren't added. */
    days: z.record(z.string(), daySchema).default({}),
    listId: uuidSchema(),
    /** The lines taken out before adding. */
    out: z.array(z.int()).default([]),
    /** By each kind's key, the training it counts for. Null keeps it under its own name. Left out, it isn't added. */
    places: z.record(z.string(), uuidSchema().nullable()),
  }),
  name: "addPastTraining",
  needs: "runs",
  output: z.object({ added: z.int().nonnegative() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { answers, days, listId, out, places }) => {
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

    const isOut = new Set(out);

    const adding = plan.found.flatMap(({ key, line, person, place }) => {
      const doneOn = line.doneOn ?? days[key];
      const trainingId = places[key];

      return trainingId === undefined || !doneOn || isOut.has(place)
        ? []
        : [{ doneOn, line, personId: person.id, place, trainingId }];
    });

    const addedOn = new Map(adding.map(({ doneOn, place }) => [place, doneOn]));

    const asked = new Set(
      planPast({ lines: found.lines, people, places: known }).kinds.flatMap(({ takers }) =>
        takers.map(({ line }) => line),
      ),
    );

    // The list's page goes on showing what came of it, and nothing somebody took out.
    const isStranger = new Set(plan.strangerPlaces);

    const lines = found.lines.flatMap((line, place) => {
      const doneOn = addedOn.get(place);

      if (isStranger.has(place)) {
        return [];
      }

      if (doneOn) {
        return [{ ...line, doneOn }];
      }

      return asked.has(place) ? [] : [line];
    });

    await db
      .update(tables.teamsImports)
      .set({ rows: { kind: "list", lines, unread: found.unread } })
      .where(eq(tables.teamsImports.id, listId));

    // Nothing on it is lost: whoever isn't there yet waits on a list of their own.
    if (isStranger.size > 0) {
      const waiting = found.lines.filter((_, place) => isStranger.has(place));

      await db
        .insert(tables.teamsImports)
        .values({
          fileName,
          kind: "proofs",
          rows: { isKept: true, kind: "list", lines: waiting, unread: [] },
        });
    }

    const proofs = adding.map(({ doneOn, line, personId, trainingId }) => ({
      doneOn: new Date(doneOn),
      fileName,
      personId,
      taughtBy: line.teacher,
      title: line.training ?? fileName ?? "",
      trainingId,
      validUntil: line.validUntil ? new Date(line.validUntil) : null,
    }));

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
