import { type TransactionClient, sql } from "@zoonk/db";
import { BrandDocumentAudience, BrandDocumentOrigin, BrandDocumentTopic } from "@zoonk/db/enums";
import { webUrlSchema } from "@zoonk/utils/web-url";
import { z } from "zod";
import { toDocumentAddress } from "../../brands/documents/_utils/document-address";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { ONLY_THEIR_PEOPLE, toAudience } from "../_utils/fix-scope";
import { archiveHandlers } from "./company-archive";
import { createHandler } from "./company-create";
import { sharedRowHandler } from "./shared-row";

const MAX_TITLE = 160;

const title = z.string().trim().min(1).max(MAX_TITLE);

const topic = z
  .enum(BrandDocumentTopic)
  .meta({ description: "product: help with its products. culture: how the company works" });

const documentFields = { title, topic };

export const documentSet = sharedRowHandler({
  audience: "company",
  fields: documentFields,
  load: async (db, id) => {
    const row = await db.brandDocument.findUnique({ where: { id } });

    return (
      row && {
        problem: row.archivedAt ? "This document is archived. Restore it first." : undefined,
        row: { title: row.title, topic: row.topic },
        unit: { id, kind: "brandDocument" },
      }
    );
  },
  model: "BrandDocument",
  rules:
    "A document's title and what it's about. Who can read it never changes, since lessons were written for those people: archive it and add it again.",
  table: sql`brand_documents`,
  write: (tx, id, values) =>
    tx.brandDocument.update({
      data: z.object(documentFields).partial().parse(values),
      where: { id },
    }),
});

function oweReading({
  deciderId,
  documentId,
  tx,
}: {
  deciderId?: string;
  documentId: string;
  tx: TransactionClient;
}): Promise<void> {
  if (!deciderId) {
    throw new Error("Nobody approved this document.");
  }

  return oweFollowUps({
    db: tx,
    followUps: [{ input: { documentId }, kind: "readBrandDocument" }],
    userId: deciderId,
  });
}

export const documentArchive = archiveHandlers({
  load: async (db, id) => {
    const row = await db.brandDocument.findUnique({ where: { id } });
    return row && { archived: row.archivedAt !== null, state: {} };
  },
  model: "BrandDocument",
  rules: "Nothing new is written from it. Lessons already written stay.",
  state: z.object({}),
  table: sql`brand_documents`,
  unit: (id) => ({ id, kind: "brandDocument" }),
  write: async (tx, { archived, id }, { deciderId, now }) => {
    const { url } = await tx.brandDocument.update({
      data: { archivedAt: archived ? now : null },
      where: { id },
    });

    // An address may have changed while nobody read it. A file is as it was.
    if (!archived && url) {
      await oweReading({ deciderId, documentId: id, tx });
    }
  },
});

const newDocumentFields = z.strictObject({
  audience: z
    .enum(BrandDocumentAudience)
    .optional()
    .meta({ description: "team: only the company's own members, in its private courses" }),
  title: title.optional().meta({ description: "Its address when left out" }),
  topic: topic.default("product"),
  url: webUrlSchema.meta({ description: "The site's or folder's address" }),
});

const newDocumentRow = newDocumentFields.extend({
  origin: z.enum(BrandDocumentOrigin).exclude(["upload"]),
  title,
});

export const documentCreate = createHandler({
  fields: newDocumentFields,
  model: "BrandDocument",
  prepare: async (db, { fields, organizationId, scope }) => {
    const address = toDocumentAddress(fields.url);
    const audience = toAudience({ asked: fields.audience, scope });

    if (!audience) {
      return { problem: ONLY_THEIR_PEOPLE };
    }

    if (!address || address.origin === "upload") {
      return { problem: "Nobody outside your network can open that address." };
    }

    const same = await db.brandDocument.findFirst({
      where: { archivedAt: null, audience, organizationId, url: address.url },
    });

    return same
      ? { problem: `${same.title} already reads that address.` }
      : {
          row: {
            ...fields,
            ...address,
            audience,
            origin: address.origin,
            title: fields.title ?? address.title,
          },
        };
  },
  row: newDocumentRow,
  rules:
    "create: { url, title?, topic?, audience? } adds a website, a section of one or a GitHub folder to read. A file is uploaded in the dashboard.",
  table: sql`brand_documents`,
  teams: {
    rules:
      "create: { url, title? } adds a website, a section of one or a GitHub folder to read. Nothing is written from it until a course names it. A file is uploaded in Zoonk.",
  },
  toFields: ({ origin: _origin, ...fields }) => fields,
  undo: documentArchive.undoCreate,
  unit: (id) => ({ id, kind: "brandDocument" }),
  write: async (tx, { id, organizationId, row }, { deciderId }) => {
    await tx.brandDocument.create({ data: { ...row, id, organizationId } });
    await oweReading({ deciderId, documentId: id, tx });
  },
});
