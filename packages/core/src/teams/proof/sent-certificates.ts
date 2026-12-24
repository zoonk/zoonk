import "server-only";
import { DbNull, prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  defineOwnChange,
  defineOwnRead,
  defineTeamsChange,
  defineTeamsRead,
} from "../access/define-teams-capability";
import { type OwnDb } from "../access/own-db";
import { systemDb } from "../access/system-db";
import { notThere, refuse } from "../access/teams-answer";
import { toIsoDay } from "../required/_utils/today";
import { getEditionTitles } from "../trainings/get-edition";
import { lockPeople } from "../work/_utils/lock-people";
import { addOutsideProofs } from "./_utils/outside-proof";
import { toOwnProofFile } from "./proof-files";

const MAX_TEXT = 200;
const MOST_WAITING = 20;
const textSchema = z.string().trim().min(1).max(MAX_TEXT);
const daySchema = z.iso.date();

const saidSchema = z.strictObject({
  doneOn: daySchema,
  givenBy: textSchema.nullable(),
  title: textSchema,
  validUntil: daySchema.nullable(),
});

/** One on its way in, in the column that also holds a list. It counts for nothing until somebody says yes. */
const sentSchema = z.object({
  file: z.string(),
  kind: z.literal("certificate"),
  personId: uuidSchema(),
  said: saidSchema,
});

type Sent = z.output<typeof sentSchema>;

/** The photo of one that waits, or null for a row of the same column that is a list. */
export function readSentFile(rows: unknown): string | null {
  return sentSchema.safeParse(rows).data?.file ?? null;
}

function isInOrder({ doneOn, validUntil }: z.output<typeof saidSchema>): boolean {
  return validUntil === null || doneOn <= validUntil;
}

/** Somebody's certificate from another school, with its photo. Whoever runs training says if it counts. */
export const sendCertificate = defineOwnChange({
  input: z.strictObject({ said: saidSchema.refine(isInOrder), url: z.string() }),
  name: "sendCertificate",
  output: z.object({ id: uuidSchema() }),
  run: async ({ actor, now, tx }, { said, url }) => {
    const file = toOwnProofFile(actor, url);

    if (!file) {
      return notThere();
    }

    if (new Date(said.doneOn) > now) {
      return refuse("notYet");
    }

    const { organizationId, personId } = actor;
    const db = systemDb(tx, organizationId);

    // One photo is one certificate, so turning one down can never take another's with it.
    await lockPeople(tx, { organizationId, personIds: [personId] });

    const [inProof, inLine] = await Promise.all([
      db.teamsProof.count({ where: { fileUrl: file } }),
      db.teamsImport.count({ where: { kind: "proofs", rows: { equals: file, path: ["file"] } } }),
    ]);

    if (inProof + inLine > 0) {
      return refuse("alreadySent");
    }

    const waiting = await db.teamsImport.count({
      where: {
        appliedAt: null,
        kind: "proofs",
        rows: { equals: actor.personId, path: ["personId"] },
        undoneAt: null,
      },
    });

    if (waiting >= MOST_WAITING) {
      return refuse("tooMany");
    }

    const sent: Sent = { file, kind: "certificate", personId: actor.personId, said };
    const { id } = await db.teamsImport.create({ data: { kind: "proofs", rows: sent } });
    return { id };
  },
});

const mineSchema = z.object({
  /** Null for one that isn't ours to vouch for. */
  code: z.string().nullable(),
  doneOn: daySchema,
  id: uuidSchema(),
  isWaiting: z.boolean(),
  title: z.string(),
  validUntil: daySchema.nullable(),
});

/** Whether it's ours to vouch for. One from elsewhere is called what its own paper says. */
function isOurs({ source }: { source: string }): boolean {
  return source === "here" || source === "inPerson";
}

/**
 * What they have a proof of, newest first. A corrected one stands for the one it corrects. What they took here is
 * called what they saw it called, whatever language the record is in.
 */
export async function readOwnProofs(db: OwnDb, organizationId: string) {
  const [proofs, person] = await Promise.all([
    db.teamsProof.findMany({ orderBy: [{ doneOn: "desc" }, { id: "desc" }] }),
    db.teamsPerson.findFirst(),
  ]);

  const replaced = new Set(proofs.map(({ correctsId }) => correctsId));
  const kept = proofs.filter(({ id }) => !replaced.has(id));

  const taken = kept.flatMap(({ id, language, source, trainingId }) =>
    isOurs({ source }) && trainingId
      ? [{ id, language: language ?? person?.language ?? null, trainingId }]
      : [],
  );

  const titles = await getEditionTitles({ asked: taken, organizationId });
  const titleOf = new Map(taken.map(({ id }, index) => [id, titles[index]]));

  return kept.map((proof) => ({
    ...proof,
    code: isOurs(proof) ? proof.code : null,
    title: titleOf.get(proof.id) ?? proof.title,
  }));
}

/** Everything they have a proof of, and what waits for a yes. */
export const seeMyCertificates = defineOwnRead({
  input: z.strictObject({}),
  name: "seeMyCertificates",
  output: z.object({ certificates: z.array(mineSchema) }),
  run: async ({ actor, db }) => {
    const [proofs, sent] = await Promise.all([
      readOwnProofs(db, actor.organizationId),
      systemDb(prisma, actor.organizationId).teamsImport.findMany({
        orderBy: { createdAt: "desc" },
        where: {
          appliedAt: null,
          kind: "proofs",
          rows: { equals: actor.personId, path: ["personId"] },
          undoneAt: null,
        },
      }),
    ]);

    const waiting = sent.flatMap(({ id, rows }) => {
      const read = sentSchema.safeParse(rows);

      return read.success ? [{ code: null, id, isWaiting: true, ...pickSaid(read.data.said) }] : [];
    });

    return {
      certificates: [
        ...waiting,
        ...proofs.map(({ code, doneOn, id, title, validUntil }) => ({
          code,
          doneOn: toIsoDay(doneOn),
          id,
          isWaiting: false,
          title,
          validUntil: validUntil && toIsoDay(validUntil),
        })),
      ],
    };
  },
});

function pickSaid({ doneOn, title, validUntil }: z.output<typeof saidSchema>) {
  return { doneOn, title, validUntil };
}

/** Certificates people sent that wait for a yes. */
export const listSentCertificates = defineTeamsRead({
  input: z.strictObject({}),
  name: "listSentCertificates",
  needs: "runs",
  output: z.array(
    saidSchema.extend({
      id: uuidSchema(),
      person: z.object({ id: uuidSchema(), name: z.string() }),
    }),
  ),
  reach: "people",
  run: async ({ db }) => {
    const imports = await db.teamsImport.findMany({
      orderBy: { createdAt: "asc" },
      where: { appliedAt: null, kind: "proofs", undoneAt: null },
    });

    const sent = imports.flatMap(({ id, rows }) => {
      const read = sentSchema.safeParse(rows);
      return read.success ? [{ ...read.data, id }] : [];
    });

    const people = await db.teamsPerson.findMany({
      select: { id: true, name: true },
      where: { id: { in: sent.map(({ personId }) => personId) }, leftOn: null },
    });

    return sent.flatMap(({ id, personId, said }) => {
      const person = people.find((known) => known.id === personId);
      return person ? [{ ...said, id, person }] : [];
    });
  },
  tool: false,
});

/** Whether one counts, for what and until when, by whoever looked at it. What isn't good goes, photo included. */
export const answerCertificate = defineTeamsChange({
  input: z.strictObject({
    certificateId: uuidSchema(),
    /** Null: it doesn't count. */
    counts: z
      .strictObject({ said: saidSchema.refine(isInOrder), trainingId: uuidSchema().nullable() })
      .nullable(),
  }),
  name: "answerCertificate",
  needs: "runs",
  output: z.object({
    added: z.boolean(),
    /** The photo of one that doesn't count, which nothing names anymore. */
    unusedFile: z.string().nullable(),
  }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { certificateId, counts }) => {
    const [claimed] = await db.teamsImport.updateManyAndReturn({
      data: counts ? { appliedAt: now } : { undoneAt: now },
      where: { appliedAt: null, id: certificateId, kind: "proofs", undoneAt: null },
    });

    if (!claimed) {
      const answered = await db.teamsImport.count({ where: { id: certificateId, kind: "proofs" } });
      return answered > 0 ? refuse("alreadyAnswered") : notThere();
    }

    const read = sentSchema.safeParse(claimed.rows);

    if (!read.success) {
      return notThere();
    }

    const { file, personId } = read.data;

    const [person, training] = await Promise.all([
      db.teamsPerson.findFirst({ where: { id: personId, leftOn: null } }),
      counts?.trainingId
        ? db.teamsTraining.findFirst({
            where: { id: counts.trainingId, state: { not: "retired" } },
          })
        : null,
    ]);

    if (!person || (counts?.trainingId && !training)) {
      return notThere();
    }

    if (counts) {
      const { doneOn, givenBy, title, validUntil } = counts.said;

      await addOutsideProofs(tx, {
        confirmedBy: actor.name,
        importId: null,
        now,
        organizationId: actor.organizationId,
        proofs: [
          {
            doneOn: new Date(doneOn),
            fileUrl: file,
            personId,
            taughtBy: givenBy,
            title,
            trainingId: counts.trainingId,
            validUntil: validUntil ? new Date(validUntil) : null,
          },
        ],
        source: "elsewhere",
      });
    } else {
      await db.teamsImport.updateMany({ data: { rows: DbNull }, where: { id: certificateId } });
    }

    return {
      aboutId: personId,
      after: counts ? { ...pickSaid(counts.said), counts: true } : { counts: false },
      before: null,
      output: { added: counts !== null, unusedFile: counts ? null : file },
    };
  },
  tool: false,
});
