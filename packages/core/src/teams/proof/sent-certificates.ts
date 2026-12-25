import "server-only";
import { db, desc, eq, foundRow, jsonAt, matching, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import {
  defineOwnChange,
  defineOwnRead,
  defineTeamsChange,
  defineTeamsRead,
} from "../access/define-teams-capability";
import { type OwnDb } from "../access/own-db";
import { systemDb } from "../access/system-db";
import { notThere, refuse } from "../access/teams-answer";
import { getLastDayReached } from "../required/_utils/today";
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

/** In the column that also holds a list. It counts for nothing until somebody says yes. */
const sentSchema = z.object({
  file: z.string(),
  kind: z.literal("certificate"),
  personId: uuidSchema(),
  said: saidSchema,
});

type Sent = z.output<typeof sentSchema>;

export function readSentFile(rows: unknown): string | null {
  return sentSchema.safeParse(rows).data?.file ?? null;
}

function isInOrder({ doneOn, validUntil }: z.output<typeof saidSchema>): boolean {
  return validUntil === null || doneOn <= validUntil;
}

export const sendCertificate = defineOwnChange({
  input: z.strictObject({ said: saidSchema.refine(isInOrder), url: z.string() }),
  name: "sendCertificate",
  output: z.object({ id: uuidSchema() }),
  run: async ({ actor, now, tx }, { said, url }) => {
    const file = toOwnProofFile(actor, url);

    if (!file) {
      return notThere();
    }

    const { organizationId, personId } = actor;
    const client = systemDb(tx, organizationId);

    const { company, ...person } = foundRow(
      await client.query.teamsPeople.findFirst({
        columns: { timeZone: true },
        where: { id: personId },
        with: { company: { columns: { timeZone: true } } },
      }),
    );

    if (said.doneOn > toIsoDay(getLastDayReached({ company, now, person }))) {
      return refuse("notYet");
    }

    // One photo is one certificate, so turning one down can never take another's with it.
    await lockPeople(tx, { organizationId, personIds: [personId] });

    const [inProof, inLine] = await Promise.all([
      client.$count(tables.teamsProofs, eq(tables.teamsProofs.fileUrl, file)),
      client.$count(
        tables.teamsImports,
        matching.teamsImports({
          RAW: (row) => jsonAt(row.rows, ["file"]).eq(file),
          kind: "proofs",
        }),
      ),
    ]);

    if (inProof + inLine > 0) {
      return refuse("alreadySent");
    }

    const waiting = await client.$count(
      tables.teamsImports,
      matching.teamsImports({
        RAW: (row) => jsonAt(row.rows, ["personId"]).eq(actor.personId),
        appliedAt: { isNull: true },
        kind: "proofs",
        undoneAt: { isNull: true },
      }),
    );

    if (waiting >= MOST_WAITING) {
      return refuse("tooMany");
    }

    const sent: Sent = { file, kind: "certificate", personId: actor.personId, said };

    const { id } = foundRow(
      await client.insert(tables.teamsImports).values({ kind: "proofs", rows: sent }).returning(),
    );

    return { id };
  },
});

const mineSchema = z.object({
  code: z.string().nullable(),
  doneOn: daySchema,
  id: uuidSchema(),
  isWaiting: z.boolean(),
  title: z.string(),
  validUntil: daySchema.nullable(),
});

function isOurs({ source }: { source: string }): boolean {
  return source === "here" || source === "inPerson";
}

export async function readOwnProofs(client: OwnDb, organizationId: string) {
  const [proofs, person] = await Promise.all([
    client.query.teamsProofs.findMany({ orderBy: (row) => [desc(row.doneOn), desc(row.id)] }),
    client.query.teamsPeople.findFirst(),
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

export const seeMyCertificates = defineOwnRead({
  input: z.strictObject({}),
  name: "seeMyCertificates",
  output: z.object({ certificates: z.array(mineSchema) }),
  run: async ({ actor, db: client }) => {
    const [proofs, sent] = await Promise.all([
      readOwnProofs(client, actor.organizationId),
      systemDb(db, actor.organizationId).query.teamsImports.findMany({
        orderBy: { createdAt: "desc" },
        where: {
          RAW: (row) => jsonAt(row.rows, ["personId"]).eq(actor.personId),
          appliedAt: { isNull: true },
          kind: "proofs",
          undoneAt: { isNull: true },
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

export const listSentCertificates = defineTeamsRead({
  input: z.strictObject({}),
  name: "listSentCertificates",
  needs: "runs",
  output: z.array(
    saidSchema.extend({
      id: uuidSchema(),
      isPicture: z.boolean(),
      person: z.object({ id: uuidSchema(), name: z.string() }),
    }),
  ),
  reach: "people",
  run: async ({ db: client }) => {
    const imports = await client.query.teamsImports.findMany({
      orderBy: { createdAt: "asc" },
      where: { appliedAt: { isNull: true }, kind: "proofs", undoneAt: { isNull: true } },
    });

    const sent = imports.flatMap(({ id, rows }) => {
      const read = sentSchema.safeParse(rows);
      return read.success ? [{ ...read.data, id }] : [];
    });

    const people = await client.query.teamsPeople.findMany({
      columns: { id: true, name: true },
      where: { id: { in: sent.map(({ personId }) => personId) }, leftOn: { isNull: true } },
    });

    return sent.flatMap(({ file, id, personId, said }) => {
      const person = people.find((known) => known.id === personId);
      return person ? [{ ...said, id, isPicture: !file.endsWith(".pdf"), person }] : [];
    });
  },
  tool: false,
});

export const answerCertificate = defineTeamsChange({
  input: z.strictObject({
    certificateId: uuidSchema(),
    counts: z
      .strictObject({ said: saidSchema.refine(isInOrder), trainingId: uuidSchema().nullable() })
      .nullable(),
  }),
  name: "answerCertificate",
  needs: "runs",
  output: z.object({ added: z.boolean() }),
  reach: "people",
  run: async ({ actor, db: client, now, tx }, { certificateId, counts }) => {
    const [claimed] = await client
      .update(tables.teamsImports)
      .set(counts ? { appliedAt: now } : { undoneAt: now })
      .where(
        matching.teamsImports({
          appliedAt: { isNull: true },
          id: certificateId,
          kind: "proofs",
          undoneAt: { isNull: true },
        }),
      )
      .returning();

    if (!claimed) {
      const answered = await client.$count(
        tables.teamsImports,
        matching.teamsImports({ id: certificateId, kind: "proofs" }),
      );

      return answered > 0 ? refuse("alreadyAnswered") : notThere();
    }

    const read = sentSchema.safeParse(claimed.rows);

    if (!read.success) {
      return notThere();
    }

    const { file, personId } = read.data;

    const [person, training] = await Promise.all([
      client.query.teamsPeople.findFirst({ where: { id: personId, leftOn: { isNull: true } } }),
      counts?.trainingId
        ? client.query.teamsTrainings.findFirst({
            where: { id: counts.trainingId, state: { ne: "retired" } },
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
      await client
        .update(tables.teamsImports)
        .set({ rows: null })
        .where(eq(tables.teamsImports.id, certificateId));

      await oweFollowUps({
        db: tx,
        followUps: [
          { input: { files: [file], folders: [], publicFolders: [] }, kind: "removeFiles" },
        ],
        userId: actor.userId,
      });
    }

    return {
      aboutId: personId,
      after: counts ? { ...pickSaid(counts.said), counts: true } : { counts: false },
      before: null,
      output: { added: counts !== null },
    };
  },
  tool: false,
});
