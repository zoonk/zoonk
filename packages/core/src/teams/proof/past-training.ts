import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lawCards } from "../../requirements/requirements";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { changeTeams } from "../access/run-teams-capability";
import { type TeamsAnswer, notThere, refuse } from "../access/teams-answer";
import { askedSchema, getLawGiving } from "../giving/_utils/law-giving";
import { droppedListInput, startList, startedListOutput } from "../joining/_utils/dropped-list";
import { type SentList, readSentRows } from "../joining/list/read-sent-rows";
import { findStillHere } from "../people/_utils/find-to-change";
import { readSaidGroups, saidGroupsSchema, tickedSchema } from "../required/_utils/said-groups";
import { getCompanyDay } from "../required/_utils/today";
import { findLaw } from "../required/law-reader";
import { toLawTitle } from "../required/to-law-training";
import { addedRecordsSchema, readAddedRecords } from "./_utils/added-records";
import { LIST_UNDO, findListUndo } from "./_utils/kept-records";
import { readListed, sayWhoTheyAre } from "./_utils/listed-trainings";
import { addOutsideProofs } from "./_utils/outside-proof";
import { findPastList, readListedPeople } from "./_utils/past-list";
import { addPickedLaws } from "./_utils/picked-laws";
import { planPast, toWho } from "./past/plan-past";
import { readPast } from "./past/read-past";
import { suggestPlace } from "./past/suggest-place";

const daySchema = z.iso.date();

async function readToday(db: PeopleDb, now: Date): Promise<string> {
  const company = foundRow(
    await db.query.teamsCompanies.findFirst({ columns: { timeZone: true } }),
  );

  return toIsoDay(getCompanyDay(company, now));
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
    ? changeTeams(startPastTraining, { company, input: { fileName: list.fileName, ...rows.data } })
    : rows;
}

/** Whoever the names alone don't find, picked by hand from the company's people. */
export const sayWhoIsOnList = defineTeamsChange({
  input: z.strictObject({ listId: uuidSchema(), personId: uuidSchema(), strangerId: z.string() }),
  name: "sayWhoIsOnList",
  needs: "runs",
  output: z.object({ id: uuidSchema() }),
  reach: "people",
  run: async ({ db }, { listId, personId, strangerId }) => {
    const found = await findPastList(db, listId);

    if (!found) {
      return notThere();
    }

    await findStillHere(db, personId);

    const { isKept, kind, unread } = found;

    const lines = found.lines.map((line) =>
      toWho(line) === strangerId ? { ...line, personId } : line,
    );

    const { rowCount } = await db
      .update(tables.teamsImports)
      .set({ rows: { isKept, kind, lines, unread } })
      .where(matching.teamsImports({ appliedAt: { isNull: true }, id: listId }));

    return rowCount
      ? { aboutId: listId, after: null, before: null, output: { id: listId } }
      : refuse("alreadyAdded");
  },
  tool: false,
});

const takerSchema = z.object({
  doneOn: daySchema.nullable(),
  line: z.int(),
  name: z.string(),
  personId: uuidSchema(),
  validUntil: daySchema.nullable(),
});

const kindSchema = z.object({
  key: z.string(),
  /** A training's id, or a card's for a law that isn't on the list yet. */
  suggestedId: z.string().nullable(),
  takers: z.array(takerSchema),
  title: z.string().nullable(),
});

const withoutDaySchema = z.object({
  name: z.string(),
  training: z.string().nullable(),
  written: z.string().nullable(),
});

export const readPastTraining = defineTeamsRead({
  input: z.strictObject({ listId: uuidSchema() }),
  name: "readPastTraining",
  needs: "runs",
  output: z.object({
    /** What only the company can say of its people, by the training or the law each is asked for. */
    asked: z.array(z.object({ groups: askedSchema, placeId: z.string() })),
    fileName: z.string().nullable(),
    id: uuidSchema(),
    isAdded: z.boolean(),
    isKept: z.boolean(),
    kinds: z.array(kindSchema),
    /** What the names on it name, that isn't on the company's list yet. Picking one adds it. */
    laws: z.array(z.object({ cardId: z.string(), title: z.string() })),
    /** What came of it, once it's added. */
    records: z.array(addedRecordsSchema),
    saidGroups: saidGroupsSchema,
    /** Whoever isn't somebody here for sure. `sayWhoIsOnList` says who one of them is. */
    strangers: z.array(z.object({ id: z.string(), name: z.string() })),
    today: daySchema,
    trainings: z.array(z.object({ id: uuidSchema(), title: z.string() })),
    /** Whether it can still be taken back. */
    undo: z.enum(LIST_UNDO),
    unread: z.array(z.string()),
    withoutDay: z.array(withoutDaySchema),
  }),
  reach: "people",
  run: async ({ db, now }, { listId }) => {
    const found = await findPastList(db, listId);

    if (!found) {
      return notThere();
    }

    const [people, { company, language, place, trainings }] = await Promise.all([
      readListedPeople(db),
      readListed(db),
    ]);

    const plan = planPast({
      lines: found.lines,
      people,
      suggest: (title) => suggestPlace(title, { place, trainings }),
    });

    const { appliedAt, fileName } = found.list;
    const suggested = new Set(plan.kinds.map(({ suggestedId }) => suggestedId));
    const laws = lawCards.filter(({ id }) => suggested.has(id));

    const read = [
      ...trainings.flatMap((training) => {
        const law = findLaw(company, training);
        return law ? [{ law, placeId: training.id }] : [];
      }),
      ...laws.map((card) => ({ law: { card, reader: { place } }, placeId: card.id })),
    ];

    return {
      ...plan,
      asked: read.flatMap(({ law: { card, reader }, placeId }) => {
        const { asked } = getLawGiving(card, reader);
        return asked.length > 0 ? [{ groups: asked, placeId }] : [];
      }),
      fileName,
      id: listId,
      isAdded: appliedAt !== null,
      isKept: found.isKept,
      laws: laws.map((card) => ({ cardId: card.id, title: toLawTitle(card, { language, place }) })),
      records: appliedAt ? await readAddedRecords(db, listId) : [],
      saidGroups: await readSaidGroups(db, {
        laws: read.map(({ law }) => law),
        where: { leftOn: { isNull: true } },
      }),
      today: await readToday(db, now),
      trainings: trainings.map(({ id, title }) => ({ id, title })),
      undo: await findListUndo(db, { list: found.list, now }),
      unread: found.unread,
    };
  },
  tool: false,
});

export const addPastTraining = defineTeamsChange({
  input: z.strictObject({
    /** By each kind's key, the day of whoever the list only ticks. Without one, they aren't added. */
    days: z.record(z.string(), daySchema).default({}),
    listId: uuidSchema(),
    /** The lines taken out before adding. */
    out: z.array(z.int()).default([]),
    /** By each kind's key, the training it counts for, or the card of a law to add. Null keeps it under its own name. Left out, it isn't added. */
    places: z.record(z.string(), z.string().nullable()),
    ticked: tickedSchema.optional(),
  }),
  name: "addPastTraining",
  needs: "runs",
  output: z.object({ added: z.int().nonnegative() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { days, listId, out, places, ticked = [] }) => {
    const found = await findPastList(db, listId);

    if (!found) {
      return notThere();
    }

    // Claimed first, so two presses at once add it once.
    const claimed =
      (
        await db
          .update(tables.teamsImports)
          .set({ appliedAt: now })
          .where(matching.teamsImports({ appliedAt: { isNull: true }, id: listId }))
      ).rowCount ?? 0;

    if (claimed === 0) {
      return refuse("alreadyAdded");
    }

    const [people, { place: companyPlace, trainings }] = await Promise.all([
      readListedPeople(db),
      readListed(db),
    ]);

    const known = new Set(trainings.map(({ id }) => id));

    const picked = new Set(
      Object.values(places).filter((id): id is string => id !== null && !known.has(id)),
    );

    const added = await addPickedLaws(
      { actor, db, tx },
      { ids: [...picked].toSorted(), place: companyPlace },
    );

    const plan = planPast({ lines: found.lines, people });

    const { fileName } = found.list;

    const isOut = new Set(out);

    const adding = plan.found.flatMap(({ key, line, person, place }) => {
      const doneOn = line.doneOn ?? days[key];
      const said = places[key];
      const trainingId = said ? (added.get(said) ?? said) : said;

      return trainingId === undefined || !doneOn || isOut.has(place)
        ? []
        : [{ doneOn, line, personId: person.id, place, trainingId }];
    });

    // What was added is in its records from here on, and nothing somebody took out is said again.
    const lines = found.lines.filter(({ doneOn, isTaken }) => doneOn === null && !isTaken);

    await db
      .update(tables.teamsImports)
      .set({ rows: { kind: "list", lines, unread: found.unread } })
      .where(eq(tables.teamsImports.id, listId));

    // Nothing on it is lost: whoever isn't there yet waits on a list of their own.
    const isStranger = new Set(plan.strangerPlaces);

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

    // Before their records are written, which say until when they're good.
    await sayWhoTheyAre({ db, tx }, { adding, organizationId: actor.organizationId, ticked });

    const count = await addOutsideProofs(tx, {
      confirmedBy: actor.name,
      importId: listId,
      now,
      organizationId: actor.organizationId,
      proofs,
      source: "beforeZoonk",
    });

    return {
      aboutId: listId,
      after: { added: count, fileName },
      before: null,
      output: { added: count },
    };
  },
  tool: false,
});
