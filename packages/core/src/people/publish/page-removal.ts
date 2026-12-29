import "server-only";
import { del } from "@vercel/blob";
import { type TransactionClient, db, eq, foundRow, tables } from "@zoonk/db";
import { after } from "next/server";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { notifyPersonTags } from "../../cache/revalidate-course-content";
import { getPersonCacheTag } from "../../cache/tags";
import { startPageRemoval } from "../../follow-ups/follow-up-starter";
import { isUploadedPicture } from "../_utils/uploaded-picture";
import { readPageTags } from "./page-notice";

/** Every picture we store that their page has, shown or not. */
export async function readPagePictures(tx: TransactionClient, userId: string): Promise<string[]> {
  const user = await tx.query.users.findFirst({
    columns: { image: true },
    where: { id: userId },
    with: { projects: { columns: { imageUrl: true } } },
  });

  const urls = [user?.image ?? null, ...(user?.projects ?? []).map(({ imageUrl }) => imageUrl)];
  return [...new Set(urls)].filter((url) => isUploadedPicture(url));
}

async function owe(
  tx: TransactionClient,
  { pictures, tags }: { pictures: string[]; tags: string[] },
): Promise<void> {
  const { id } = await tx
    .insert(tables.pageRemovals)
    .values({ pictures, tags })
    .returning({ id: tables.pageRemovals.id })
    .then(foundRow);

  after(async () => {
    revalidateCacheTags(tags);
    await startPageRemoval(id);
  });
}

/**
 * Call it in the transaction that takes pictures off a page. Their files are deleted, then the copies
 * each app resized for a phone, which would otherwise answer for weeks at the address people saw.
 */
export async function owePictureRemoval(
  tx: TransactionClient,
  { pictures, userId }: { pictures: readonly (string | null)[]; userId: string },
): Promise<void> {
  const uploaded = pictures.filter((url) => isUploadedPicture(url));

  if (uploaded.length > 0) {
    await owe(tx, { pictures: uploaded, tags: [getPersonCacheTag(userId)] });
  }
}

/** Call it in the transaction that closes an account's page, while its rows still say what it had. */
export async function oweClosedPage(tx: TransactionClient, userId: string): Promise<void> {
  const pictures = await readPagePictures(tx, userId);

  const publicPage = await tx.query.profiles.findFirst({
    columns: { userId: true },
    where: { publishedAt: { isNotNull: true }, userId },
  });

  if (publicPage || pictures.length > 0) {
    await owe(tx, { pictures, tags: await readPageTags(userId, tx) });
  }
}

function findRemoval(id: string) {
  return db.query.pageRemovals.findFirst({ where: { id } });
}

/** Internal, for the removal's workflow. Throws until the files are gone and every app answers. */
export async function deleteRemovedPictures(id: string): Promise<void> {
  const removal = await findRemoval(id);

  if (!removal) {
    return;
  }

  const { pictures, tags } = removal;
  await Promise.all([notifyPersonTags({ tags }), pictures.length > 0 && del(pictures)]);
}

/** Internal, for the removal's workflow. Throws until every app dropped its copies. */
export async function dropPictureCopies(id: string): Promise<void> {
  const removal = await findRemoval(id);

  if (removal) {
    await notifyPersonTags(removal);
  }
}

/** Internal, for the removal's workflow, once no copy can be made again. */
export async function endPageRemoval(id: string): Promise<void> {
  await db.delete(tables.pageRemovals).where(eq(tables.pageRemovals.id, id));
}

/** Internal, for the daily sweep: those whose run never started or failed. */
export async function listOwedPageRemovals(): Promise<string[]> {
  const rows = await db.query.pageRemovals.findMany({
    columns: { id: true },
    orderBy: { owedAt: "asc" },
  });

  return rows.map(({ id }) => id);
}
