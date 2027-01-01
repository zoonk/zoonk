import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { deleteUploadedBlob, keepUploadedBlob } from "../../library/sources/upload-blob";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { type PrivateUpload } from "../_utils/private-upload";
import { claimSetupUse, getSourceEditor, hasSetupRoom, isInSetup } from "../_utils/setup";
import { publishBrandChanges } from "../changes/publish-brand-changes";
import { withTeamLocked } from "../team/lock-team";
import { hasWebsiteSearchLeft } from "../websites/website-searches";
import { isCompanyFile } from "./_utils/company-file";
import { toDocumentAddress } from "./_utils/document-address";
import { findSameAddress } from "./_utils/same-address";
import { DOCUMENT_USES, documentAddressSchema, documentFileSchema } from "./contract";
import { readDocumentAgain } from "./read-document-again";
import { dropPassedOver, openUploadPlace, registerDocumentFile } from "./register-document";

type EditorRefusal = BrandRefusal | { status: "subscriptionNeeded" };

type Added = { documentId: string; status: "added" };
/** It has all we read for a company before its academy is live. */
type SetupFull = { status: "setupFull" };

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
  | { status: "ready"; upload: PrivateUpload }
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

  return hasUploadsLeft
    ? { status: "ready", upload: await openUploadPlace({ fileName, organizationId }) }
    : { status: "limited" };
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

    return registerDocumentFile(tx, {
      file: { fileName, pathname, replaces: replaced },
      organizationId,
      use: DOCUMENT_USES[use],
      userId,
    });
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
    await dropPassedOver({ documentId, pathname: passedOver });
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
 * edit. One that couldn't be read is read again.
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
    if (same.state === "failed") {
      await readDocumentAgain({ documentId: same.id, organizationId: actor.organizationId });
    }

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
