import { sql } from "@zoonk/db";
import { BrandDocumentAudience, BrandDocumentOrigin, BrandDocumentTopic } from "@zoonk/db/enums";
import { webUrlSchema } from "@zoonk/utils/web-url";
import { z } from "zod";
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
  write: (tx, { archived, id }, { now }) =>
    tx.brandDocument.update({ data: { archivedAt: archived ? now : null }, where: { id } }),
});

const newDocumentFields = z.strictObject({
  audience: z
    .enum(BrandDocumentAudience)
    .default("public")
    .meta({ description: "team: only the company's own members, in its private courses" }),
  origin: z.enum(BrandDocumentOrigin).exclude(["upload"]),
  title,
  topic: topic.default("product"),
  url: webUrlSchema.meta({ description: "The site's or folder's address" }),
});

export const documentCreate = createHandler({
  fields: newDocumentFields,
  model: "BrandDocument",
  prepare: async (db, { fields, organizationId, seesTeam }) => {
    const same = await db.brandDocument.findFirst({
      where: {
        archivedAt: null,
        organizationId,
        url: fields.url,
        ...(!seesTeam && { audience: "public" }),
      },
    });

    return same ? { problem: `${same.title} already reads that address.` } : { row: fields };
  },
  row: newDocumentFields,
  rules:
    "create: { origin: site or github, url, title, topic?, audience? } adds an address to read. A file is uploaded in the dashboard.",
  table: sql`brand_documents`,
  toFields: (row) => row,
  undo: documentArchive.undoCreate,
  unit: (id) => ({ id, kind: "brandDocument" }),
  write: (tx, { id, organizationId, row }) =>
    tx.brandDocument.create({ data: { ...row, id, organizationId } }),
});
