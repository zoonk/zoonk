import "server-only";
import { DbNull, type TeamsProof, type TransactionClient } from "@zoonk/db";
import { toUTCMidnight } from "@zoonk/utils/date";
import { deleteStoredFiles } from "../../files/delete-stored-files";
import { type SystemDb, systemDb } from "../access/system-db";
import { KEPT_DAYS, findWhoIsGone } from "../people/forget-who-left";
import { addDays, latest } from "../work/_utils/days";
import { signatureSchema } from "../work/work-facts";
import { getProofFile } from "./_utils/proof-file";

type Over = Pick<TeamsProof, "correctsId" | "fileUrl" | "id" | "signature" | "workId">;

const OVER = { correctsId: true, fileUrl: true, id: true, signature: true, workId: true } as const;

/** What these take the place of goes with them, or the one that was wrong would stand again. */
async function withCorrected(db: SystemDb, proofs: readonly Over[]): Promise<Over[]> {
  const ids = proofs.flatMap(({ correctsId }) => correctsId ?? []);

  if (ids.length === 0) {
    return [...proofs];
  }

  const earlier = await db.teamsProof.findMany({ select: OVER, where: { id: { in: ids } } });
  return [...proofs, ...(await withCorrected(db, earlier))];
}

/** One sheet can be the photo of a whole room, so it goes with the last record that stands on it. */
async function findUnusedFiles(db: SystemDb, proofs: readonly Over[]): Promise<string[]> {
  const files = [...new Set(proofs.flatMap((proof) => getProofFile(proof) ?? []))];

  if (files.length === 0) {
    return [];
  }

  const [standing, waiting] = await Promise.all([
    db.teamsProof.findMany({ select: { fileUrl: true }, where: { fileUrl: { in: files } } }),
    db.teamsWork.findMany({
      select: { signature: true },
      where: { doneOn: null, signature: { not: DbNull } },
    }),
  ]);

  const used = new Set([
    ...standing.map(({ fileUrl }) => fileUrl),
    ...waiting.map(({ signature }) => signatureSchema.safeParse(signature).data?.sheet?.fileUrl),
  ]);

  return files.filter((file) => !used.has(file));
}

/** The last day a record can be opened by somebody who leaves on this one, as `forgetProofs` decides it. */
export function getLastKeptDay(
  { keepUntil }: Pick<TeamsProof, "keepUntil">,
  { leavesOn }: { leavesOn: Date },
): Date {
  return latest(addDays(leavesOn, KEPT_DAYS), keepUntil ?? leavesOn);
}

/**
 * A proof goes once the last day its law wants it kept passed, and one no law asks for goes with its person, 30 days
 * after they left. One that's still good stays while they work there, however long ago its law let it go: without it
 * they'd look like somebody nobody trained. Run twice, it changes nothing.
 */
export async function forgetProofs(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<number> {
  const db = systemDb(tx, organizationId);
  const { kept } = await findWhoIsGone(db, now);
  // The database counts the day the same way, and refuses one that isn't over.
  const passed = { lt: toUTCMidnight(now) };
  const isGone = { personId: { notIn: kept.map(({ id }) => id) } };

  const over = await db.teamsProof.findMany({
    select: OVER,
    where: {
      OR: [
        { keepUntil: null, ...isGone },
        { keepUntil: passed, ...isGone },
        { keepUntil: passed, validUntil: passed },
      ],
      correctedBy: { none: {} },
    },
  });

  const proofs = await withCorrected(db, over);

  if (proofs.length === 0) {
    return 0;
  }

  const { count } = await db.teamsProof.deleteMany({
    where: { id: { in: proofs.map(({ id }) => id) } },
  });

  // What they signed, and what they sent, go with the record of it.
  await db.teamsWork.updateMany({
    data: { signature: DbNull },
    where: { doneOn: { not: null }, id: { in: proofs.flatMap(({ workId }) => workId ?? []) } },
  });

  const files = await findUnusedFiles(db, proofs);

  await Promise.all(
    files.map((file) =>
      db.teamsImport.updateMany({
        data: { rows: DbNull },
        where: { kind: "proofs", rows: { equals: file, path: ["file"] } },
      }),
    ),
  );

  // Last, so a file that couldn't be deleted leaves its records for another day.
  if (files.length > 0) {
    await deleteStoredFiles(files);
  }

  return count;
}
