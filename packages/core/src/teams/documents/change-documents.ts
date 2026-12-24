import { type TransactionClient } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { isCompanyFile } from "../../brands/documents/_utils/company-file";
import { toDocumentAddress } from "../../brands/documents/_utils/document-address";
import { DOCUMENT_USES } from "../../brands/documents/contract";
import {
  openUploadPlace,
  oweReading,
  readAgain,
  registerDocumentFile,
  skipUnread,
} from "../../brands/documents/register-document";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { hasLivePlan } from "../has-live-plan";
import { isAlone } from "../is-alone";

const MAX_FILE_NAME = 200;
const MAX_PATHNAME = 500;
const MAX_ADDRESS = 2000;
/** What somebody alone can have read before anybody pays, taken out or not. */
const MAX_FREE_DOCUMENTS = 5;

const documentSchema = z.strictObject({ documentId: uuidSchema() });
const addedSchema = z.object({ documentId: uuidSchema() });

/** Reading one can cost us, so a company with no plan has a few, for the course it tries. */
async function checkMayAdd(
  tx: TransactionClient,
  {
    isAnother = true,
    now,
    organizationId,
  }: {
    /** False when it takes another's place, or reads one again, which a company that doesn't pay can't repeat. */
    isAnother?: boolean;
    now: Date;
    organizationId: string;
  },
): Promise<void> {
  if (await hasLivePlan(organizationId, { db: tx, now })) {
    return;
  }

  if (!isAnother || !(await isAlone(tx, organizationId))) {
    refuse("noPlan");
  }

  await tx.$queryRaw`SELECT 1 FROM organizations WHERE id = ${organizationId}::uuid FOR NO KEY UPDATE`;

  if ((await tx.brandDocument.count({ where: { organizationId } })) >= MAX_FREE_DOCUMENTS) {
    refuse("freeUsed");
  }
}

/** A place for one file, which the browser sends straight to our private storage. It writes nothing. */
export const openDocumentUpload = defineTeamsRead({
  input: z.strictObject({ fileName: z.string().trim().min(1).max(MAX_FILE_NAME) }),
  name: "openDocumentUpload",
  needs: "writes",
  output: z.object({
    headers: z.record(z.string(), z.string()),
    pathname: z.string(),
    url: z.string(),
  }),
  reach: "company",
  run: ({ actor: { organizationId } }, { fileName }) =>
    openUploadPlace({ fileName, organizationId }),
  tool: false,
});

/** A file that arrived in that place: a document of its own, or a newer one in the place of `replaces`. */
export const addDocumentFile = defineTeamsChange({
  input: z.strictObject({
    fileName: z.string().trim().min(1).max(MAX_FILE_NAME),
    pathname: z.string().min(1).max(MAX_PATHNAME),
    replaces: uuidSchema().optional(),
  }),
  name: "addDocumentFile",
  needs: "writes",
  output: addedSchema.extend({
    /** A newer file nobody read yet, which this one passed over. */
    passedOver: z.string().nullable(),
  }),
  reach: "company",
  run: async ({ actor: { organizationId, userId }, now, tx }, file) => {
    if (!isCompanyFile({ organizationId, pathname: file.pathname })) {
      return notThere();
    }

    await checkMayAdd(tx, { isAnother: !file.replaces, now, organizationId });

    const { documentId, passedOver } = await registerDocumentFile(tx, {
      file,
      organizationId,
      use: DOCUMENT_USES.team,
      userId,
    });

    if (!documentId) {
      return notThere();
    }

    return {
      aboutId: documentId,
      after: { file: file.fileName },
      before: null,
      output: { documentId, passedOver },
    };
  },
  tool: false,
});

/** A website, a section of one or a folder on GitHub. One that's there already is the same document. */
export const addDocumentAddress = defineTeamsChange({
  input: z.strictObject({ url: z.string().trim().min(1).max(MAX_ADDRESS) }),
  name: "addDocumentAddress",
  needs: "writes",
  output: addedSchema,
  reach: "company",
  run: async ({ actor: { organizationId, userId }, now, tx }, { url }) => {
    const address = toDocumentAddress(url);

    if (!address || address.origin === "upload") {
      return refuse("badAddress");
    }

    const { origin, title } = address;
    const after = { address: address.url };

    const same = await tx.brandDocument.findFirst({
      where: { archivedAt: null, organizationId, url: address.url },
    });

    if (same) {
      return { aboutId: same.id, after, before: null, output: { documentId: same.id } };
    }

    await checkMayAdd(tx, { now, organizationId });

    const { id: documentId } = await tx.brandDocument.create({
      data: { ...DOCUMENT_USES.team, organizationId, origin, title, url: address.url },
    });

    await oweReading(tx, { documentId, userId });
    return { aboutId: documentId, after, before: null, output: { documentId } };
  },
  tool: false,
});

/** Reads an address again now, instead of on its day of the week. */
export const readDocumentAgain = defineTeamsChange({
  input: documentSchema,
  name: "readDocumentAgain",
  needs: "writes",
  output: addedSchema,
  reach: "company",
  run: async ({ actor: { organizationId, userId }, now, tx }, { documentId }) => {
    await checkMayAdd(tx, { isAnother: false, now, organizationId });

    return (await readAgain(tx, { documentId, organizationId, userId }))
      ? { aboutId: documentId, after: { again: true }, before: null, output: { documentId } }
      : notThere();
  },
  tool: false,
});

/** Uses a file without the pages nobody could read. Whoever presses it was told which. */
export const skipUnreadPages = defineTeamsChange({
  input: documentSchema,
  name: "skipUnreadPages",
  needs: "writes",
  output: addedSchema,
  reach: "company",
  run: async ({ actor: { organizationId, userId }, tx }, { documentId }) => {
    const theirs = { archivedAt: null, id: documentId, organizationId };

    if ((await tx.brandDocument.count({ where: theirs })) === 0) {
      return notThere();
    }

    return (await skipUnread(tx, { documentId, organizationId, userId }))
      ? { aboutId: documentId, after: { skipped: true }, before: null, output: { documentId } }
      : refuse("nothingUnread");
  },
  tool: false,
});

/** Nothing new is written from it. The courses written already stay as they are. */
export const takeOutDocument = defineTeamsChange({
  input: documentSchema,
  name: "takeOutDocument",
  needs: "writes",
  output: addedSchema,
  reach: "company",
  run: async ({ actor: { organizationId }, now, tx }, { documentId }) => {
    const document = await tx.brandDocument.findFirst({
      where: { id: documentId, organizationId },
    });

    if (!document) {
      return notThere();
    }

    await tx.brandDocument.update({
      data: { archivedAt: document.archivedAt ?? now },
      where: { id: documentId },
    });

    return {
      aboutId: documentId,
      after: { state: "takenOut" },
      before: { title: document.title },
      output: { documentId },
    };
  },
  tool: false,
});
