import "server-only";
import {
  and,
  executeSql,
  found,
  isPrismaUniqueConstraintError,
  prisma,
  queryRows,
  sql,
} from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { buildSourceIdentityKey } from "@zoonk/utils/identity-key";
import { documentStructure } from "./_utils/page-readings";
import { canCheckUploadVisibility } from "./load-source-documents";
import { deletePublicFileCopy, keepPublicFileCopy } from "./public-file-copy";
import { getKnownReusePolicy } from "./reuse-policy";
import { SOURCE_READ_VERSION } from "./source-contract";
import { deleteUploadedBlob } from "./upload-blob";
import { fetchAndParse, toDownload } from "./web-sources";

export type ShareUploadInput = {
  sourceId: string;
  language: string;
  publisher: string | null;
  title: string;
  url: string;
};

export type SharedUpload = { merged: boolean; sourceId: string };

type PublisherCopy = Awaited<ReturnType<typeof fetchAndParse>>;

async function mergeIntoPublicSource({
  privateSourceId,
  publicSourceId,
}: {
  privateSourceId: string;
  publicSourceId: string;
}) {
  const linkedUserIds = await prisma.orm.public.LearnerSource.where({ sourceId: publicSourceId })
    .select("userId")
    .all();

  await prisma.transaction(async (tx) => {
    // Learner writes, such as answering an ask with the upload, lock the learner first; so does
    // this, so one answered meanwhile is carried over and neither waits on the other's links.
    await queryRows(
      sql`
      SELECT id FROM users
      WHERE id IN (SELECT user_id FROM learner_sources WHERE source_id = ${privateSourceId}::uuid)
      ORDER BY id FOR NO KEY UPDATE`,
      { id: "pg/text@1" },
      tx,
    );

    // A lesson write waiting to save what it read from the upload saves it before the move, or
    // finds the upload gone.
    await queryRows(
      sql`SELECT id FROM sources WHERE id = ${privateSourceId}::uuid FOR UPDATE`,
      { id: "pg/text@1" },
      tx,
    );

    // Clients keep the id the upload returned, in drafts and in screens still open.
    await executeSql(
      sql`
      INSERT INTO source_redirects (from_id, to_id, user_id)
      SELECT id, ${publicSourceId}::uuid, owner_id FROM sources
      WHERE id = ${privateSourceId}::uuid AND owner_id IS NOT NULL`,
      tx,
    );

    // A goal that already reads the shared copy keeps that link, which takes on the upload and the
    // ask it answered, so sending it again can't answer that goal's ask twice.
    await executeSql(
      sql`
      INSERT INTO goal_sources (goal_id, source_id, origin, answered_at, created_at)
      SELECT goal_id, ${publicSourceId}::uuid, origin, answered_at, created_at FROM goal_sources
      WHERE source_id = ${privateSourceId}::uuid
      ON CONFLICT (goal_id, source_id) DO UPDATE
      SET origin = CASE WHEN EXCLUDED.origin = 'upload' THEN EXCLUDED.origin ELSE goal_sources.origin END,
        answered_at = GREATEST(goal_sources.answered_at, EXCLUDED.answered_at)`,
      tx,
    );

    await tx.orm.public.StepSource.where((read) =>
      and(
        read.sourceId.eq(privateSourceId),
        read.step.some((step) => step.sources.some({ sourceId: publicSourceId })),
      ),
    ).deleteAndCount();

    await tx.orm.public.StepSource.where({ sourceId: privateSourceId }).updateAndCount({
      sourceId: publicSourceId,
    });

    // A learner who already follows the shared copy keeps that link, which takes on their upload.
    await executeSql(
      sql`
      UPDATE learner_sources AS kept
      SET origin = CASE WHEN moved.origin = 'upload' THEN moved.origin ELSE kept.origin END,
        organization_ids = ARRAY(
          SELECT DISTINCT unnest(kept.organization_ids || moved.organization_ids)
        )
      FROM learner_sources AS moved
      WHERE moved.source_id = ${privateSourceId}::uuid
        AND kept.source_id = ${publicSourceId}::uuid
        AND kept.user_id = moved.user_id`,
      tx,
    );

    await tx.orm.public.LearnerSource.where((link) =>
      and(
        link.sourceId.eq(privateSourceId),
        link.userId.in(linkedUserIds.map(({ userId }) => userId)),
      ),
    ).deleteAndCount();

    await tx.orm.public.LearnerSource.where({ sourceId: privateSourceId }).updateAndCount({
      sourceId: publicSourceId,
    });

    await tx.orm.public.SourceUpload.where({ sourceId: privateSourceId }).updateAndCount({
      sourceId: publicSourceId,
    });

    await found(tx.orm.public.Source.where({ id: privateSourceId }).deleteAll());
  });
}

function findPublicCopy(contentHash: string) {
  return prisma.orm.public.Source.where({ contentHash, organizationId: null, visibility: "public" })
    .select("id")
    .first();
}

async function publishCopy({
  copy,
  input,
}: {
  copy: PublisherCopy;
  input: ShareUploadInput;
}): Promise<SharedUpload | null> {
  const publicCopy = await findPublicCopy(copy.contentHash);

  if (publicCopy) {
    await mergeIntoPublicSource({ privateSourceId: input.sourceId, publicSourceId: publicCopy.id });
    return { merged: true, sourceId: publicCopy.id };
  }

  const shared = await safeAsync(() =>
    found(
      prisma.orm.public.Source.where({ id: input.sourceId }).updateAll({
        blobUrl: null,
        extractedText: copy.parsed.text?.trim() ? copy.parsed.text : null,
        fetchedAt: new Date(),
        identityKey: buildSourceIdentityKey({ contentHash: copy.contentHash, url: null }),
        language: input.language,
        mimeType: copy.contentType,
        ownerId: null,
        publisher: input.publisher,
        readState: null,
        readVersion: SOURCE_READ_VERSION,
        reusePolicy:
          getKnownReusePolicy({ publisher: input.publisher, url: copy.url }) ?? undefined,
        structure: documentStructure(copy.parsed),
        title: input.title,
        url: copy.url,
        visibility: "public",
      }),
    ),
  );

  // Either a share of the same text finished first, or a freshness check moved the copy first
  // shared with this text to a newer edition, which this upload doesn't match: it stays private.
  if (shared.error && isPrismaUniqueConstraintError(shared.error)) {
    return (await findPublicCopy(copy.contentHash)) ? publishCopy({ copy, input }) : null;
  }

  if (shared.error) {
    throw shared.error;
  }

  return { merged: false, sourceId: input.sourceId };
}

/**
 * Shares an upload only when the publisher's copy at `url` reads the same, and then reads only that
 * copy, from its address: the learner's file may carry pages or notes the classifier never read.
 */
export async function shareSourceUpload(input: ShareUploadInput): Promise<SharedUpload | null> {
  const upload = await prisma.orm.public.Source.where({ id: input.sourceId })
    .select("blobUrl", "contentHash", "kind", "readState", "visibility")
    .first();

  if (!upload || !canCheckUploadVisibility(upload)) {
    return null;
  }

  const copy = await fetchAndParse(input.url);

  if (copy.contentHash !== upload.contentHash) {
    return null;
  }

  // Kept under the upload's own row before it turns public, so a failed write leaves it private to
  // be shared again. A merge removes that row, and the earlier public source keeps its own copy.
  await keepPublicFileCopy({ download: toDownload(copy), sourceId: input.sourceId });

  const shared = await publishCopy({ copy, input });

  if (shared?.merged) {
    await deletePublicFileCopy({ contentHash: copy.contentHash, id: input.sourceId });
  }

  if (shared && upload.blobUrl) {
    await deleteUploadedBlob(upload.blobUrl);
  }

  return shared;
}
