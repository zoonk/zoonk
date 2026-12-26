import "server-only";
import { db as everyDb } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { systemDb } from "../access/system-db";
import { isOnMonthAlone } from "../path/_utils/in-a-month";
import { readKeptRecords } from "../proof/_utils/kept-records";
import { getProofFile } from "../proof/_utils/proof-file";
import { findWhoLeft } from "./_utils/find-who-left";
import { readToday } from "./_utils/read-today";
import { findWhoIsGone } from "./forget-who-left";

const FINISHED = ["language", "meeting", "news", "situation", "task", "training"] as const;

/** What they finished that no record says: a practice, or something to read. */
async function readOtherWorks(
  db: PeopleDb,
  { inProof, personIds }: { inProof: ReadonlySet<string | null>; personIds: readonly string[] },
) {
  const works = await db.query.teamsWorks.findMany({
    orderBy: { doneOn: "desc" },
    where: { doneOn: { isNotNull: true }, personId: { in: [...personIds] } },
    with: {
      assignment: { columns: { language: true, pathId: true, words: true } },
      situation: { columns: { title: true } },
      training: { columns: { title: true } },
    },
  });

  return works.filter((work) => !inProof.has(work.id) && !isOnMonthAlone(work));
}

/** Whoever left, and all the company has of what they learned there, until it deletes it. */
export const seeWhoLeft = defineTeamsRead({
  input: z.strictObject({ personId: uuidSchema() }),
  name: "seeWhoLeft",
  needs: "runs",
  output: z.object({
    canComeBack: z.boolean(),
    finished: z.array(
      z.object({
        doneOn: z.date(),
        id: uuidSchema(),
        kind: z.enum(FINISHED),
        language: z.string().nullable(),
        title: z.string().nullable(),
      }),
    ),
    id: uuidSchema(),
    leftOn: z.date(),
    name: z.string(),
    records: z.array(
      z.object({
        /** The last day a law may still ask for it, which it can't be deleted before. */
        askedUntil: z.date().nullable(),
        code: z.string().nullable(),
        doneOn: z.date(),
        hasFile: z.boolean(),
        id: uuidSchema(),
        title: z.string(),
      }),
    ),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ actor, db, now }, { personId }) => {
    const { ids: personIds, leftOn, person } = await findWhoLeft(db, personId);

    const [records, { kept }, { today }] = await Promise.all([
      readKeptRecords(db, { now, personIds }),
      findWhoIsGone(systemDb(everyDb, actor.organizationId), now),
      readToday(db, now),
    ]);

    const inProof = new Set(records.map(({ proof }) => proof.workId));
    const works = await readOtherWorks(db, { inProof, personIds });

    return {
      canComeBack: kept.some(({ id }) => id === personId),
      finished: works.flatMap(({ assignment, doneOn, id, kind, situation, training }) =>
        doneOn
          ? [
              {
                doneOn,
                id,
                kind,
                language: assignment.language,
                title: training?.title ?? situation?.title ?? assignment.words,
              },
            ]
          : [],
      ),
      id: person.id,
      leftOn,
      name: person.name,
      records: records.map(({ askedUntil, proof }) => ({
        askedUntil,
        code: proof.source === "here" || proof.source === "inPerson" ? proof.code : null,
        doneOn: proof.doneOn,
        hasFile: getProofFile(proof) !== null,
        id: proof.id,
        title: proof.title,
      })),
      today,
    };
  },
  tool: false,
});
