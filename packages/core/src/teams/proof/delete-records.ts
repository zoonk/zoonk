import "server-only";
import { type TeamsProof, jsonAt, tables } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { defineTeamsChange } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { type SystemDb, systemDb } from "../access/system-db";
import { findWhoLeft } from "../people/_utils/find-who-left";
import { signatureSchema } from "../work/work-facts";
import { readKeptRecords } from "./_utils/kept-records";
import { getProofFile } from "./_utils/proof-file";
import { sentSchema } from "./_utils/sent-certificate";

/** Many at once would be one long row. */
const FILES_EACH = 500;

/** One sheet can be the photo of a whole room, so it goes with the last record that stands on it. */
async function findUnusedFiles(db: SystemDb, files: readonly string[]): Promise<string[]> {
  const [proofs, signed] = await Promise.all([
    db.query.teamsProofs.findMany({
      columns: { fileUrl: true, signature: true },
      where: { OR: [{ fileUrl: { in: [...files] } }, { signature: { isNotNull: true } }] },
    }),
    db.query.teamsWorks.findMany({
      columns: { signature: true },
      where: { signature: { isNotNull: true } },
    }),
  ]);

  const used = new Set([
    ...proofs.map((proof) => getProofFile(proof)),
    ...signed.map(({ signature }) => signatureSchema.safeParse(signature).data?.sheet?.fileUrl),
  ]);

  return [...new Set(files)].filter((file) => !used.has(file));
}

/** The certificates they sent, whatever the company answered. The one a kept record came from stays with it. */
async function deleteSent(
  db: SystemDb,
  { keptFiles, personIds }: { keptFiles: ReadonlySet<string>; personIds: readonly string[] },
): Promise<string[]> {
  const sent = await db.query.teamsImports.findMany({
    where: {
      OR: personIds.map((personId) => ({
        RAW: (row: typeof tables.teamsImports) => jsonAt(row.rows, ["personId"]).eq(personId),
      })),
      kind: "proofs",
    },
  });

  const going = sent.flatMap(({ id, rows }) => {
    const { data } = sentSchema.safeParse(rows);
    return data && !keptFiles.has(data.file) ? [{ file: data.file, id }] : [];
  });

  await db
    .delete(tables.teamsImports)
    .where(matching.teamsImports({ id: { in: going.map(({ id }) => id) } }));

  return going.map(({ file }) => file);
}

function listFiles(proofs: readonly TeamsProof[]): string[] {
  return proofs.flatMap((proof) => getProofFile(proof) ?? []);
}

/**
 * All the company has of what somebody who left learned there. What a law may still ask for stays until its day, which
 * the page says beside it, and nothing else ever deletes a record.
 */
export const deleteRecords = defineTeamsChange({
  // Nobody brings them back meanwhile.
  changesPeople: true,
  input: z.strictObject({ personId: uuidSchema() }),
  name: "deleteRecords",
  needs: "owns",
  output: z.object({ deleted: z.int().nonnegative(), kept: z.int().nonnegative() }),
  reach: "people",
  run: async ({ actor, db: client, now, tx }, { personId }) => {
    const { ids: personIds } = await findWhoLeft(client, personId);
    const { organizationId } = actor;

    const db = systemDb(tx, organizationId);
    const records = await readKeptRecords(client, { now, personIds });
    const kept = records.filter(({ askedUntil }) => askedUntil).flatMap(({ chain }) => chain);
    const going = records.filter(({ askedUntil }) => !askedUntil).flatMap(({ chain }) => chain);

    await db
      .delete(tables.teamsProofs)
      .where(matching.teamsProofs({ id: { in: going.map(({ id }) => id) } }));

    const works = await db
      .delete(tables.teamsWorks)
      .where(
        matching.teamsWorks({
          id: { notIn: kept.flatMap(({ workId }) => workId ?? []) },
          personId: { in: personIds },
        }),
      )
      .returning();

    const sent = await deleteSent(db, { keptFiles: new Set(listFiles(kept)), personIds });

    const files = await findUnusedFiles(db, [
      ...listFiles(going),
      ...works.flatMap(
        ({ signature }) => signatureSchema.safeParse(signature).data?.sheet?.fileUrl ?? [],
      ),
      ...sent,
    ]);

    await oweFollowUps({
      db: tx,
      followUps: chunk(files, FILES_EACH).map((some) => ({
        input: { files: some, folders: [], publicFolders: [] },
        kind: "removeFiles" as const,
      })),
      userId: actor.userId,
    });

    const stays = records.filter(({ askedUntil }) => askedUntil).length;

    return {
      aboutId: personId,
      after: { kept: stays },
      before: { records: records.length },
      isRepeat: going.length + works.length + sent.length === 0,
      output: { deleted: records.length - stays, kept: stays },
    };
  },
  tool: false,
});
