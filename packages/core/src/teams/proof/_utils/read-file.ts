import "server-only";
import { type TeamsTraining } from "@zoonk/db";
import { type TeamsWhere } from "@zoonk/db/teams-models";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type LawCard } from "../../../requirements/requirement-contract";
import { findLawCard } from "../../../requirements/requirements";
import { type PeopleDb } from "../../access/company-db";
import { readCoverage } from "../../required/_utils/coverage";
import { listTickers } from "../../required/_utils/duties";
import { readWhatsLeft } from "../../required/_utils/read-whats-left";
import { getCompanyDay, toIsoDay } from "../../required/_utils/today";
import { WHATS_LEFT } from "../../required/_utils/whats-left";
import { readCompanyPart } from "../../required/company-part";
import { proofRecordSchema, toProofRecord } from "./proof-record";

const daySchema = z.iso.date();

/** What an inspector is shown, which is all `TeamsLink.shows` holds. Everything left out is everything there is. */
export const shownSchema = z.strictObject({
  from: daySchema.nullable().default(null),
  to: daySchema.nullable().default(null),
  /** Empty: whatever a law asks of the company. */
  trainingIds: z.array(uuidSchema()).default([]),
});

export type Shown = z.output<typeof shownSchema>;

const missingSchema = z.object({
  excused: z
    .object({ isAway: z.boolean(), until: daySchema.nullable(), why: z.string().nullable() })
    .nullable(),
  /** Null: all of it, or a part that's theirs to say. */
  left: z.enum(WHATS_LEFT).nullable(),
  name: z.string(),
});

/** Something the law asks of the company itself that somebody there ticked, by the line of its card. */
const tickedSchema = z.object({ by: z.string().nullable(), id: z.string(), on: daySchema });

const trainingSchema = z.object({
  cardId: z.string().nullable(),
  duties: z.array(tickedSchema),
  id: uuidSchema(),
  law: z.object({ name: z.string(), url: z.string() }).nullable(),
  /** First in the file: who still has to, and who's away or excused, until when and why. */
  missing: z.array(missingSchema),
  records: z.array(proofRecordSchema),
  title: z.string(),
});

/** The exact words people were shown, once however many people saw them. */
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

/** The trainings asked for, and what was kept of each. */
async function readKept(db: PeopleDb, { now, shown }: { now: Date; shown: Shown }) {
  const { from, to } = shown;

  const [company, { name }, trainings] = await Promise.all([
    db.teamsCompany.findFirstOrThrow(),
    db.organization.read(),
    db.teamsTraining.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      where: whichTrainings(shown),
    }),
  ]);

  const ids = trainings.map(({ id }) => id);
  const today = getCompanyDay(company, now);

  const [coverage, proofs] = await Promise.all([
    readCoverage(db, { today, trainingIds: ids }),
    db.teamsProof.findMany({
      orderBy: [{ personName: "asc" }, { doneOn: "desc" }],
      where: {
        correctedBy: { none: {} },
        doneOn: { ...(from && { gte: new Date(from) }), ...(to && { lte: new Date(to) }) },
        trainingId: { in: ids },
      },
    }),
  ]);

  const texts = await db.teamsText.findMany({
    orderBy: [{ title: "asc" }, { hash: "asc" }],
    where: {
      hash: { in: [...new Set(proofs.flatMap(({ textHashes }) => textHashes))] },
      kind: { in: ["lesson", "policy"] },
    },
  });

  return {
    coverage,
    name,
    proofs,
    texts,
    ticked: await readTicked(db, trainings),
    today,
    trainings,
  };
}

type Ticked = z.output<typeof tickedSchema>;

/** What each training's law asks of the company itself that somebody ticked, with who and when. */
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

function whichTrainings({ trainingIds }: Shown): TeamsWhere<"TeamsTraining"> {
  return trainingIds.length > 0
    ? { id: { in: trainingIds } }
    : { cardId: { not: null }, state: { not: "retired" } };
}

/** Everything a company can show about what its people were taught. Whose records it has is the door's to say. */
export async function readFile(
  db: PeopleDb,
  { now, organizationId, shown }: { now: Date; organizationId: string; shown: Shown },
): Promise<InspectorFile> {
  const [{ coverage, name, proofs, texts, ticked, today, trainings }, left] = await Promise.all([
    readKept(db, { now, shown }),
    readWhatsLeft(db, { now, organizationId, trainings: whichTrainings(shown) }),
  ]);

  const { from, to } = shown;

  return {
    company: name,
    from,
    madeOn: toIsoDay(today),
    to,
    trainings: trainings.map(({ cardId, id, title }) => ({
      cardId,
      duties: ticked.get(id) ?? [],
      id,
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
    words: texts,
  };
}
