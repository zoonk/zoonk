import "server-only";
import {
  type Filter,
  type TeamsProof,
  type TransactionClient,
  db,
  foundRow,
  jsonAt,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { addDays, latest } from "@zoonk/utils/calendar-day";
import { toUTCMidnight } from "@zoonk/utils/date";
import { deleteStoredFiles } from "../../files/delete-stored-files";
import { findLawCard } from "../../requirements/requirements";
import { type SystemDb, systemDb } from "../access/system-db";
import { KEPT_DAYS, findWhoIsGone } from "../people/forget-who-left";
import { listPossibleFacts, readPlacedCompany } from "../required/law-facts";
import { getKeepUntil } from "../work/_utils/write-proof";
import { signatureSchema } from "../work/work-facts";
import { getProofFile } from "./_utils/proof-file";

async function readChains(
  client: SystemDb,
  chains: readonly TeamsProof[][],
): Promise<TeamsProof[][]> {
  const ids = chains.flatMap((chain) => chain.at(-1)?.correctsId ?? []);

  if (ids.length === 0) {
    return [...chains];
  }

  const earlier = await client.query.teamsProofs.findMany({ where: { id: { in: [...ids] } } });
  const byId = new Map(earlier.map((proof) => [proof.id, proof]));

  const longer = chains.map((chain) => {
    const before = byId.get(chain.at(-1)?.correctsId ?? "");
    return { chain: before ? [...chain, before] : chain, isWhole: !before };
  });

  return [
    ...longer.filter(({ isWhole }) => isWhole).map(({ chain }) => chain),
    ...(await readChains(
      client,
      longer.filter(({ isWhole }) => !isWhole).map(({ chain }) => chain),
    )),
  ];
}

type Asking = {
  company: Awaited<ReturnType<typeof readPlacedCompany>>;
  today: Date;
  workplace: string | null;
};

/**
 * As its card and the company are today: what we knew the day the record was made isn't enough to delete one.
 * What the company never said, or a card we don't have anymore, isn't known, so it stays.
 */
function mayBeAsked(
  { cardId, doneOn, keepUntil, validUntil: until }: TeamsProof,
  { company, today, workplace }: Asking,
): boolean {
  const card = cardId ? findLawCard(cardId) : null;

  const days = listPossibleFacts(company, workplace).map((facts) =>
    getKeepUntil({ card, doneOn, facts, until }),
  );

  return (
    (cardId !== null && card === null) ||
    [keepUntil, ...days].some((day) => day !== null && day >= today)
  );
}

/** One sheet can be the photo of a whole room, so it goes with the last record that stands on it. */
async function findUnusedFiles(client: SystemDb, proofs: readonly TeamsProof[]): Promise<string[]> {
  const files = [...new Set(proofs.flatMap((proof) => getProofFile(proof) ?? []))];

  if (files.length === 0) {
    return [];
  }

  const [standing, waiting] = await Promise.all([
    client.query.teamsProofs.findMany({
      columns: { fileUrl: true },
      where: { fileUrl: { in: [...files] }, id: { notIn: proofs.map(({ id }) => id) } },
    }),
    client.query.teamsWorks.findMany({
      columns: { signature: true },
      where: { doneOn: { isNull: true }, signature: { isNotNull: true } },
    }),
  ]);

  const used = new Set([
    ...standing.map(({ fileUrl }) => fileUrl),
    ...waiting.map(({ signature }) => signatureSchema.safeParse(signature).data?.sheet?.fileUrl),
  ]);

  return files.filter((file) => !used.has(file));
}

export function getLastKeptDay(
  { keepUntil }: Pick<TeamsProof, "keepUntil">,
  { leavesOn }: { leavesOn: Date },
): Date {
  return latest(addDays(leavesOn, KEPT_DAYS), keepUntil ?? leavesOn);
}

/**
 * A proof goes once no law may still want it kept, and one no law asks for goes with its person, 30 days after they
 * left. One that's still good stays while they work there, however long ago its law let it go: without it they'd look
 * like somebody nobody trained. Run twice, it changes nothing.
 */
export async function forgetProofs(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<number> {
  const client = systemDb(tx, organizationId);
  // The database counts the day the same way, and refuses one that isn't over.
  const today = toUTCMidnight(now);
  const passed = { lt: today };

  const [company, { kept }] = await Promise.all([
    readPlacedCompany(client),
    findWhoIsGone(client, now),
  ]);

  const isGone = { personId: { notIn: kept.map(({ id }) => id) } } satisfies Filter<"teamsProofs">;

  const old = await client.query.teamsProofs.findMany({
    where: {
      OR: [
        { keepUntil: { isNull: true }, ...isGone },
        { keepUntil: passed, ...isGone },
        { keepUntil: passed, validUntil: passed },
      ],
      correctedBy: false,
    },
  });

  const people = await client.query.teamsPeople.findMany({
    columns: { id: true, place: true },
    where: { id: { in: old.map(({ personId }) => personId) } },
  });

  const placeOf = new Map(people.map(({ id, place }) => [id, place]));

  const chains = await readChains(
    client,
    old.map((proof) => [proof]),
  );

  // One and what it took the place of go together, or the one that was wrong would stand again.
  const proofs = chains
    .filter((chain) =>
      chain.every(
        (proof) =>
          !mayBeAsked(proof, { company, today, workplace: placeOf.get(proof.personId) ?? null }),
      ),
    )
    .flat();

  if (proofs.length === 0) {
    return 0;
  }

  const files = await findUnusedFiles(client, proofs);

  if (files.length > 0) {
    const { filesToRemove } = tables.teamsCompanies;

    await client
      .update(tables.teamsCompanies)
      .set({ filesToRemove: sql`${filesToRemove} || ${sql.param(files)}::text[]` });
  }

  const count =
    (
      await client
        .delete(tables.teamsProofs)
        .where(matching.teamsProofs({ id: { in: proofs.map(({ id }) => id) } }))
    ).rowCount ?? 0;

  // What they signed, and what they sent, go with the record of it.
  await client
    .update(tables.teamsWorks)
    .set({ signature: null })
    .where(
      matching.teamsWorks({
        doneOn: { isNotNull: true },
        id: { in: proofs.flatMap(({ workId }) => workId ?? []) },
      }),
    );

  await Promise.all(
    files.map((file) =>
      client
        .update(tables.teamsImports)
        .set({ rows: null })
        .where(
          matching.teamsImports({
            RAW: (row) => jsonAt(row.rows, ["file"]).eq(file),
            kind: "proofs",
          }),
        ),
    ),
  );

  return count;
}

/** After the write that forgot them. What couldn't go is there the next morning, and one that's gone goes again. */
export async function removeForgottenFiles(organizationId: string): Promise<void> {
  const client = systemDb(db, organizationId);

  const { filesToRemove } = foundRow(
    await client.query.teamsCompanies.findFirst({ columns: { filesToRemove: true } }),
  );

  if (filesToRemove.length === 0) {
    return;
  }

  await deleteStoredFiles(filesToRemove);

  await client
    .update(tables.teamsCompanies)
    .set({ filesToRemove: [] })
    .where(matching.teamsCompanies({ filesToRemove: { eq: filesToRemove } }));
}
