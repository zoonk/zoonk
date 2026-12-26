import "server-only";
import { issueSignedToken, presignUrl } from "@vercel/blob";
import { type TransactionClient, db, foundRow, matching, sql, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { lockBrandProducts } from "../../library/products/brand-lock";
import {
  MAX_SOURCE_UPLOAD_BYTES,
  SOURCE_UPLOAD_CONTENT_TYPES,
} from "../../library/sources/source-limits";
import { deleteUploadedBlob, keepUploadedBlob } from "../../library/sources/upload-blob";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { claimSetupUse, getSourceEditor, hasSetupRoom, isInSetup } from "../_utils/setup";
import { publishBrandChanges } from "../changes/publish-brand-changes";
import { withTeamLocked } from "../team/lock-team";
import { hasWebsiteSearchLeft } from "../websites/website-searches";
import { isCompanyFile } from "./_utils/company-file";
import { toDocumentAddress } from "./_utils/document-address";
import { findSameAddress } from "./_utils/same-address";
import { DOCUMENT_USES, documentAddressSchema, documentFileSchema } from "./contract";
import { discardUnreadFile } from "./document-file";
import { NOTHING_UNREAD } from "./document-reading";

const TOKEN_LIFETIME_MS = 900_000;
const UNREGISTERED_UPLOAD_DAYS = 1;
/** What the SDK sends with its own uploads; a request without it is refused. */
const BLOB_API_VERSION = "13";

type EditorRefusal = BrandRefusal | { status: "subscriptionNeeded" };

type Added = { documentId: string; status: "added" };
/** It has all we read for a company before its academy is live. */
type SetupFull = { status: "setupFull" };

export type DocumentUpload = { headers: Record<string, string>; pathname: string; url: string };

/**
 * A place for one file of the company's, which the browser sends straight to our private storage.
 * Its folder is the company's, so it stays when whoever sent it leaves.
 */
export async function createDocumentUpload({
  fileName,
  organizationId: asked,
}: {
  fileName: string;
  organizationId?: string;
}): Promise<
  | EditorRefusal
  | SetupFull
  /** A company setting up sent enough files today. */
  | { status: "limited" }
  | { status: "ready"; upload: DocumentUpload }
> {
  const actor = await getSourceEditor({ organizationId: asked });

  if (actor.status !== "ready") {
    return actor;
  }

  const { inSetup, organizationId } = actor;

  if (inSetup && !(await hasSetupRoom(organizationId))) {
    return { status: "setupFull" };
  }

  const hasUploadsLeft =
    !inSetup ||
    (await db.transaction((tx) => claimSetupUse(tx, { limit: "uploadsADay", organizationId })));

  if (!hasUploadsLeft) {
    return { status: "limited" };
  }

  const pathname = getSourceUploadPathname({ fileName, userId: organizationId });
  const store = getPrivateBlobStore();
  const validUntil = Date.now() + TOKEN_LIFETIME_MS;

  const token = await issueSignedToken({
    allowedContentTypes: [...SOURCE_UPLOAD_CONTENT_TYPES],
    maximumSizeInBytes: MAX_SOURCE_UPLOAD_BYTES,
    operations: ["put"],
    pathname,
    validUntil,
    ...store,
  });

  const { presignedUrl } = await presignUrl(token, {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: false,
    operation: "put",
    pathname,
    ttlDays: UNREGISTERED_UPLOAD_DAYS,
    validUntil,
  });

  return {
    status: "ready",
    upload: {
      headers: {
        "x-api-version": BLOB_API_VERSION,
        "x-vercel-blob-access": "private",
        "x-vercel-blob-store-id": store.storeId.replace(/^store_/u, ""),
      },
      pathname,
      url: presignedUrl,
    },
  };
}

/** The file that waits to replace the document's, unless a run is reading it, which deletes it itself. */
async function lockWaitingFile(
  tx: TransactionClient,
  { documentId, organizationId }: { documentId: string; organizationId: string },
): Promise<string | null> {
  await tx.execute(sql`
    SELECT id FROM brand_documents
    WHERE id = ${documentId}::uuid AND organization_id = ${organizationId}::uuid
    FOR UPDATE
  `);

  const document = await tx.query.brandDocuments.findFirst({
    columns: { replacementUrl: true },
    where: { id: documentId, organizationId, runId: { isNull: true } },
  });

  return document?.replacementUrl ?? null;
}

/** Deletes a file that was kept and then refused, unless a document of the company's is that file. */
async function dropRefusedFile({
  organizationId,
  pathname,
}: {
  organizationId: string;
  pathname: string;
}): Promise<void> {
  const used = await db.$count(
    tables.brandDocuments,
    matching.brandDocuments({
      OR: [{ replacementUrl: pathname }, { url: pathname }],
      organizationId,
    }),
  );

  const { error } = used > 0 ? {} : await safeAsync(() => deleteUploadedBlob(pathname));

  if (error) {
    reportFailure("A company's private file stayed after it was refused", { error });
  }
}

/**
 * Adds a file, or a newer one that takes the place of `documentId`'s once it's read whole. It's read
 * in the background, and who it's for can't change afterwards, since its lessons were written for
 * those people.
 */
export async function addDocumentFile({
  input,
  organizationId: asked,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<Added | EditorRefusal | SetupFull | { status: "invalid" }> {
  const parsed = documentFileSchema.safeParse(input);
  const actor = await getSourceEditor({ organizationId: asked });

  if (actor.status !== "ready") {
    return actor;
  }

  const { inSetup, organizationId, userId } = actor;

  if (!parsed.success || !isCompanyFile({ organizationId, pathname: parsed.data.pathname })) {
    return { status: "invalid" };
  }

  const { documentId: replaced, fileName, pathname, use } = parsed.data;

  // A newer file would be read past what setting up includes. Refused before it's kept, so it goes
  // by itself in a day.
  if (inSetup && (replaced || !(await hasSetupRoom(organizationId)))) {
    return { status: "setupFull" };
  }

  // An unregistered file expires in a day, and one that never arrived has nothing to keep.
  const { error: missing } = await safeAsync(() => keepUploadedBlob(pathname));

  if (missing) {
    return { status: "invalid" };
  }

  const added = await withTeamLocked(organizationId, async (tx) => {
    // An address is added under this lock, so a file and one at once never both take the last place.
    await lockBrandProducts(tx, organizationId);

    if (inSetup && !(await hasSetupRoom(organizationId, tx))) {
      return null;
    }

    const waiting = replaced
      ? await lockWaitingFile(tx, { documentId: replaced, organizationId })
      : null;

    if (replaced) {
      const count =
        (
          await tx
            .update(tables.brandDocuments)
            // A reading still going on is of an older file, so it no longer holds the document.
            .set({
              ...NOTHING_UNREAD,
              problem: null,
              replacementTitle: fileName,
              replacementUrl: pathname,
              runId: null,
              state: "owed",
            })
            .where(
              matching.brandDocuments({
                archivedAt: { isNull: true },
                id: replaced,
                organizationId,
                origin: "upload",
              }),
            )
        ).rowCount ?? 0;

      if (count === 0) {
        return { documentId: null, passedOver: null };
      }
    }

    const created = replaced
      ? { id: replaced }
      : foundRow(
          await tx
            .insert(tables.brandDocuments)
            .values({
              ...DOCUMENT_USES[use],
              organizationId,
              origin: "upload",
              title: fileName,
              url: pathname,
            })
            .returning(),
        );

    await oweFollowUps({
      db: tx,
      followUps: [{ input: { documentId: created.id }, kind: "readBrandDocument" }],
      userId,
    });

    return { documentId: created.id, passedOver: waiting };
  });

  // Another file took the last place meanwhile.
  if (!added) {
    await dropRefusedFile({ organizationId, pathname });
    return { status: "setupFull" };
  }

  const { documentId, passedOver } = added;

  // Someone removed the document meanwhile.
  if (!documentId) {
    await dropRefusedFile({ organizationId, pathname });
    return { status: "notFound" };
  }

  if (passedOver) {
    const { error } = await safeAsync(() =>
      discardUnreadFile({ documentId, pathname: passedOver }),
    );

    if (error) {
      reportFailure("A company's private file stayed after a newer one replaced it", { error });
    }
  }

  revalidateCacheTags([brandTeamTag(organizationId)]);
  return { documentId, status: "added" };
}

/** What keeps one more address out. Setting up, a website past the day's searches is still read. */
async function findLimit({
  isWebsite,
  organizationId,
}: {
  isWebsite: boolean;
  organizationId: string;
}): Promise<"limited" | "setupFull" | null> {
  if (await isInSetup(organizationId)) {
    return (await hasSetupRoom(organizationId)) ? null : "setupFull";
  }

  return isWebsite && !(await hasWebsiteSearchLeft(organizationId)) ? "limited" : null;
}

/**
 * Adds a website, a section of one or a GitHub folder. It's in the company's history like any
 * edit.
 */
export async function addDocumentAddress({
  input,
  organizationId,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<
  | Added
  | EditorRefusal
  | SetupFull
  | { documentId: string; status: "alreadyAdded"; title: string }
  /** `limited`: the company connected or read enough websites today. */
  | { status: "invalid" | "limited" }
> {
  const parsed = documentAddressSchema.safeParse(input);
  const address = parsed.success ? toDocumentAddress(parsed.data.url) : null;
  const actor = await getBrandActor({ organizationId, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  if (!parsed.success || !address) {
    return { status: "invalid" };
  }

  const { audience, topic } = DOCUMENT_USES[parsed.data.use];

  const same = await findSameAddress({
    audience,
    organizationId: actor.organizationId,
    url: address.url,
  });

  if (same) {
    return { documentId: same.id, status: "alreadyAdded", title: same.title };
  }

  const isWebsite = address.origin === "site" && parsed.data.use === "product";
  const limit = await findLimit({ isWebsite, organizationId: actor.organizationId });

  if (limit) {
    return { status: limit };
  }

  const published = await publishBrandChanges({
    input: {
      fixes: [
        { changes: [{ create: { audience, topic, url: address.url }, model: "BrandDocument" }] },
      ],
    },
    organizationId: actor.organizationId,
  });

  if (published.status === "subscriptionNeeded") {
    return { status: "subscriptionNeeded" };
  }

  if (published.status !== "published") {
    return { status: "invalid" };
  }

  const fix = await db.query.contentFixes.findFirst({
    columns: { unitId: true },
    where: { batchId: published.batchId, status: "applied" },
  });

  return fix ? { documentId: fix.unitId, status: "added" } : { status: "invalid" };
}
