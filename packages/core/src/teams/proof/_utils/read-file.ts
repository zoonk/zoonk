import "server-only";
import { type Filter, type TeamsTraining, asc, desc, foundRow, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { normalizeString } from "@zoonk/utils/string";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type LawCard } from "../../../requirements/requirement-contract";
import { findLawCard } from "../../../requirements/requirements";
import { type PeopleDb } from "../../access/company-db";
import { matching } from "../../access/matching";
import { WORKS_THERE } from "../../people/_utils/find-by-name";
import { readCoverage } from "../../required/_utils/coverage";
import { listTickers } from "../../required/_utils/duties";
import { readWhatsLeft } from "../../required/_utils/read-whats-left";
import { getCompanyDay } from "../../required/_utils/today";
import { WHATS_LEFT } from "../../required/_utils/whats-left";
import { readCompanyPart } from "../../required/company-part";
import { REQUIRED_TRAININGS } from "../../required/list-required";
import { dropMarks } from "../../trainings/points/plain-words";
import { LOOSE_RECORDS } from "../loose-records";
import { proofRecordSchema, toProofRecord } from "./proof-record";

const daySchema = z.iso.date();

/** All that `TeamsLink.shows` holds. Everything left out is everything there is. */
export const shownSchema = z.strictObject({
  from: daySchema.nullable().default(null),
  /** One training kept by its own name, which no training of the company's is. */
  looseTitle: z.string().trim().min(1).nullable().default(null),
  to: daySchema.nullable().default(null),
  trainingIds: z.array(uuidSchema()).default([]),
});

export type Shown = z.output<typeof shownSchema>;

const missingSchema = z.object({
  excused: z
    .object({ isAway: z.boolean(), until: daySchema.nullable(), why: z.string().nullable() })
    .nullable(),
  left: z.enum(WHATS_LEFT).nullable(),
  name: z.string(),
});

const tickedSchema = z.object({ by: z.string().nullable(), id: z.string(), on: daySchema });

const trainingSchema = z.object({
  cardId: z.string().nullable(),
  duties: z.array(tickedSchema),
  id: uuidSchema(),
  /** Records kept by their own name, which no training of the company's has. `id` is the first one's. */
  isLoose: z.boolean(),
  law: z.object({ name: z.string(), url: z.string() }).nullable(),
  missing: z.array(missingSchema),
  records: z.array(proofRecordSchema),
  title: z.string(),
});

const wordsSchema = z.object({
  hash: z.string(),
  language: z.string(),
  title: z.string().nullable(),
  words: z.string(),
});

export const inspectorFileSchema = z.object({
  company: z.string(),
  from: daySchema.nullable(),
  madeOn: daySchema,
  to: daySchema.nullable(),
  trainings: z.array(trainingSchema),
  words: z.array(wordsSchema),
});

export type InspectorFile = z.output<typeof inspectorFileSchema>;

function toLaw(card: LawCard | null): { name: string; url: string } | null {
  const [text] = card?.texts ?? [];
  return text ? { name: text.name, url: text.url } : null;
}

async function readKept(
  db: PeopleDb,
  {
    now,
    picked,
    shown,
  }: { now: Date; picked: Awaited<ReturnType<typeof pickTrainings>>; shown: Shown },
) {
  const { from, to } = shown;
  const { hasLoose, where } = picked;

  const [company, { name }, trainings] = await Promise.all([
    db.query.teamsCompanies.findFirst().then(foundRow),
    db.organization.read(),
    db.query.teamsTrainings.findMany({
      orderBy: (row) => [asc(row.createdAt), asc(row.id)],
      where,
    }),
  ]);

  const ids = trainings.map(({ id }) => id);
  const today = getCompanyDay(company, now);

  const [coverage, proofs] = await Promise.all([
    readCoverage(db, { today, trainingIds: ids }),
    db.query.teamsProofs.findMany({
      // Two people of one name are never mixed.
      orderBy: (row) => [asc(row.personName), asc(row.personId), desc(row.doneOn), desc(row.id)],
      where: {
        correctedBy: false,
        doneOn: { ...(from && { gte: new Date(from) }), ...(to && { lte: new Date(to) }) },
        ...(hasLoose
          ? { OR: [{ trainingId: { in: ids } }, LOOSE_RECORDS] }
          : { trainingId: { in: ids } }),
      },
    }),
  ]);

  const texts = await db.query.teamsTexts.findMany({
    orderBy: (row) => [asc(row.title), asc(row.createdAt), asc(row.hash)],
    where: {
      hash: { in: [...new Set(proofs.flatMap(({ textHashes }) => textHashes))] },
      kind: { in: ["lesson", "policy"] },
    },
  });

  // One training's after another's, so the numbers a record names follow each other.
  const placeOf = new Map(
    proofs
      .flatMap(({ textHashes, trainingId }) =>
        textHashes.map((hash) => [hash, ids.indexOf(trainingId ?? "")] as const),
      )
      .toSorted(([, a], [, b]) => b - a),
  );

  return {
    coverage,
    name,
    proofs,
    texts: texts.toSorted((a, b) => (placeOf.get(a.hash) ?? 0) - (placeOf.get(b.hash) ?? 0)),
    ticked: await readTicked(db, trainings),
    today,
    trainings,
  };
}

type Ticked = z.output<typeof tickedSchema>;

async function readTicked(
  db: PeopleDb,
  trainings: readonly Pick<TeamsTraining, "companyFacts" | "id">[],
): Promise<ReadonlyMap<string, Ticked[]>> {
  const parts = trainings.map((training) => ({ id: training.id, part: readCompanyPart(training) }));

  const people = await db.names.findMany({
    where: { id: { in: parts.flatMap(({ part }) => listTickers(part)) } },
  });

  const nameOf = (byId: string) => people.find(({ id }) => id === byId)?.name ?? null;

  return new Map(
    parts.map(({ id, part }) => [
      id,
      Object.entries(part.ticks).map(([askId, { byId, on }]) => ({
        by: nameOf(byId),
        id: askId,
        on,
      })),
    ]),
  );
}

/**
 * With none picked, whatever the company asks everybody it's about to take, by law or not, and a law's course it
 * took off its list, whose records stay. With no record of any of those, whatever has one: a file is never empty
 * while there are records.
 */
async function pickTrainings(
  db: PeopleDb,
  { looseTitle, trainingIds }: Shown,
): Promise<{ hasLoose: boolean; where: Filter<"teamsTrainings"> }> {
  if (looseTitle) {
    return { hasLoose: true, where: { id: { in: [] } } };
  }

  if (trainingIds.length > 0) {
    return { hasLoose: false, where: { id: { in: [...trainingIds] } } };
  }

  const [required, laws, recorded, loose] = await Promise.all([
    db.query.teamsTrainings.findMany({ columns: { id: true }, where: REQUIRED_TRAININGS }),
    db.query.teamsTrainings.findMany({
      columns: { id: true },
      where: { cardId: { isNotNull: true }, state: "retired" },
    }),
    db.$groups(
      tables.teamsProofs,
      { by: ["trainingId"] },
      matching.teamsProofs({ correctedBy: false, trainingId: { isNotNull: true } }),
    ),
    db.$count(tables.teamsProofs, matching.teamsProofs(LOOSE_RECORDS)),
  ]);

  const withRecords = new Set(recorded.flatMap(({ trainingId }) => trainingId ?? []));

  const usual = [
    ...required.map(({ id }) => id),
    ...laws.flatMap(({ id }) => (withRecords.has(id) ? [id] : [])),
  ];

  const isEmpty = loose === 0 && !usual.some((id) => withRecords.has(id));

  return {
    hasLoose: loose > 0,
    where: { id: { in: isEmpty ? [...new Set([...usual, ...withRecords])] : usual } },
  };
}

type Kept = Awaited<ReturnType<typeof readKept>>;

/** Each by the name somebody typed, under its own, after the trainings. */
function toLoose(proofs: Kept["proofs"], looseTitle: string | null): InspectorFile["trainings"] {
  const only = looseTitle && normalizeString(looseTitle);

  const byName = Map.groupBy(
    proofs.filter(
      (proof) => proof.trainingId === null && (!only || normalizeString(proof.title) === only),
    ),
    ({ title }) => normalizeString(title),
  );

  return [...byName.values()].flatMap((records) => {
    const [first] = records;

    return first
      ? [
          {
            cardId: null,
            duties: [],
            id: first.id,
            isLoose: true,
            law: null,
            missing: [],
            records: records.map((proof) => toProofRecord(proof)),
            title: first.title,
          },
        ]
      : [];
  });
}

/** Asked for one training alone: whoever is there with no record of it by that name. */
async function listWithoutLoose(
  db: PeopleDb,
  { proofs, title }: { proofs: Kept["proofs"]; title: string | null },
): Promise<z.output<typeof missingSchema>[]> {
  if (!title) {
    return [];
  }

  const people = await db.query.teamsPeople.findMany({
    columns: { id: true, name: true, userId: true },
    orderBy: (row) => [asc(row.name), asc(row.id)],
    where: { ...WORKS_THERE, stays: { toDay: { isNull: true } } },
  });

  const nowOf = await db.findEarlier(people);

  const having = new Set(
    proofs
      .filter((proof) => normalizeString(proof.title) === normalizeString(title))
      .map(({ personId }) => nowOf.get(personId) ?? personId),
  );

  return people
    .filter(({ id }) => !having.has(id))
    .map(({ name }) => ({ excused: null, left: null, name }));
}

export async function readFile(
  db: PeopleDb,
  { now, organizationId, shown }: { now: Date; organizationId: string; shown: Shown },
): Promise<InspectorFile> {
  const picked = await pickTrainings(db, shown);

  const [{ coverage, name, proofs, texts, ticked, today, trainings }, left] = await Promise.all([
    readKept(db, { now, picked, shown }),
    readWhatsLeft(db, { now, organizationId, trainings: picked.where }),
  ]);

  const { from, to } = shown;
  const without = await listWithoutLoose(db, { proofs, title: shown.looseTitle });

  return {
    company: name,
    from,
    madeOn: toIsoDay(today),
    to,
    trainings: [
      ...trainings.map(({ cardId, id, title }) => ({
        cardId,
        duties: ticked.get(id) ?? [],
        id,
        isLoose: false,
        law: toLaw(cardId ? findLawCard(cardId) : null),
        missing: coverage(id).missing.map(({ excused, name: missing, workId }) => ({
          excused: excused && { ...excused, until: excused.until && toIsoDay(excused.until) },
          left: (workId && left.get(workId)) || null,
          name: missing,
        })),
        records: proofs
          .filter(({ trainingId }) => trainingId === id)
          .map((proof) => toProofRecord(proof)),
        title,
      })),
      ...toLoose(proofs, shown.looseTitle).map((training) => ({ ...training, missing: without })),
    ],
    words: texts.map((text) => ({
      ...text,
      words: text.kind === "lesson" ? dropMarks(text.words) : text.words,
    })),
  };
}
