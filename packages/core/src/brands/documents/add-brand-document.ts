import "server-only";
import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { keepUploadedBlob } from "../../library/sources/upload-blob";
import { type BrandRefusal, getBrandEditor } from "../_utils/brand-actor";
import { publishBrandChanges } from "../changes/publish-brand-changes";
import { isCompanyFile } from "./_utils/company-file";
import { toDocumentAddress } from "./_utils/document-address";
import { DOCUMENT_USES, documentAddressSchema, documentFileSchema } from "./contract";
import {
  type DocumentUpload,
  dropPassedOver,
  openUploadPlace,
  registerDocumentFile,
} from "./register-document";

type EditorRefusal = BrandRefusal | { status: "subscriptionNeeded" };

type Added = { documentId: string; status: "added" };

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
}): Promise<EditorRefusal | { status: "ready"; upload: DocumentUpload }> {
  const actor = await getBrandEditor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const upload = await openUploadPlace({ fileName, organizationId: actor.organizationId });
  return { status: "ready", upload };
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
}): Promise<Added | EditorRefusal | { status: "invalid" }> {
  const parsed = documentFileSchema.safeParse(input);
  const actor = await getBrandEditor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId, userId } = actor;

  if (!parsed.success || !isCompanyFile({ organizationId, pathname: parsed.data.pathname })) {
    return { status: "invalid" };
  }

  const { documentId: replaced, fileName, pathname, use } = parsed.data;

  // An unregistered file expires in a day, and one that never arrived has nothing to keep.
  const { error: missing } = await safeAsync(() => keepUploadedBlob(pathname));

  if (missing) {
    return { status: "invalid" };
  }

  const { documentId, passedOver } = await prisma.$transaction((tx) =>
    registerDocumentFile(tx, {
      file: { fileName, pathname, replaces: replaced },
      organizationId,
      use: DOCUMENT_USES[use],
      userId,
    }),
  );

  if (documentId && passedOver) {
    await dropPassedOver({ documentId, pathname: passedOver });
  }

  revalidateCacheTags([brandTeamTag(organizationId)]);
  return documentId ? { documentId, status: "added" } : { status: "notFound" };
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
  Added | EditorRefusal | { status: "alreadyAdded"; title: string } | { status: "invalid" }
> {
  const parsed = documentAddressSchema.safeParse(input);
  const address = parsed.success ? toDocumentAddress(parsed.data.url) : null;
  const actor = await getBrandEditor({ organizationId, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  if (!parsed.success || !address) {
    return { status: "invalid" };
  }

  const { audience, topic } = DOCUMENT_USES[parsed.data.use];

  const same = await prisma.brandDocument.findFirst({
    where: { archivedAt: null, audience, organizationId: actor.organizationId, url: address.url },
  });

  if (same) {
    return { status: "alreadyAdded", title: same.title };
  }

  const published = await publishBrandChanges({
    input: {
      fixes: [
        { changes: [{ create: { audience, topic, url: address.url }, model: "BrandDocument" }] },
      ],
    },
    organizationId: actor.organizationId,
  });

  if (published.status !== "published") {
    return { status: "invalid" };
  }

  const fix = await prisma.contentFix.findFirst({
    select: { unitId: true },
    where: { batchId: published.batchId, status: "applied" },
  });

  return fix ? { documentId: fix.unitId, status: "added" } : { status: "invalid" };
}
