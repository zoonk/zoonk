import { type TransactionClient, eq, foundRow, matching, tables } from "@zoonk/db";
import { BrandDocumentAudience, BrandDocumentOrigin, BrandDocumentTopic } from "@zoonk/db/enums";
import { webUrlSchema } from "@zoonk/utils/web-url";
import { z } from "zod";
import { claimSetupUse, hasSetupRoom, isInSetup } from "../../brands/_utils/setup";
import { toDocumentAddress } from "../../brands/documents/_utils/document-address";
import { findSameAddress } from "../../brands/documents/_utils/same-address";
import { listOwnWebsites } from "../../brands/websites/own-websites";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { toRegistrableDomain } from "../../library/products/registrable-domain";
import { ONLY_THEIR_PEOPLE, toAudience } from "../_utils/fix-scope";
import { archiveHandlers } from "./company-archive";
import { createHandler } from "./company-create";
import { idSchema } from "./fix-handler";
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
    const row = await db.query.brandDocuments.findFirst({ where: { id } });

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
  table: "brand_documents",
  write: (tx, id, values) =>
    tx
      .update(tables.brandDocuments)
      .set(z.object(documentFields).partial().parse(values))
      .where(eq(tables.brandDocuments.id, id))
      .returning()
      .then(foundRow),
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
    const row = await db.query.brandDocuments.findFirst({
      where: { id },
      with: { products: { orderBy: { id: "asc" }, where: { archivedAt: { isNull: true } } } },
    });

    return (
      row && {
        archived: row.archivedAt !== null,
        problem: row.isMain ? "The page was made from this website, so it stays." : undefined,
        state: { productIds: row.products.map((product) => product.id) },
      }
    );
  },
  model: "BrandDocument",
  rules:
    "Nothing new is written from it. Lessons already written stay. A site of the company's takes the products found on it off the page; their courses stay.",
  state: z.object({ productIds: z.array(idSchema).default([]) }),
  table: "brand_documents",
  unit: (id) => ({ id, kind: "brandDocument" }),
  write: async (tx, { archived, id, state: { productIds } }, { deciderId, now }) => {
    const { organizationId, origin, state, url } = foundRow(
      await tx
        .update(tables.brandDocuments)
        .set({ archivedAt: archived ? now : null })
        .where(eq(tables.brandDocuments.id, id))
        .returning(),
    );

    // Its domain can have gone to whoever runs it meanwhile, and what it sells with it.
    const { websites } = await listOwnWebsites(organizationId, tx);

    if (archived || websites.some((website) => website.id === id)) {
      await tx
        .update(tables.products)
        .set({ archivedAt: archived ? now : null })
        .where(matching.products({ id: { in: [...productIds] }, websiteDocumentId: id }));
    }

    // An address may have changed while nobody read it. A file is as it was, unless it was taken out
    // before it was ever read.
    const isUnread = origin !== "upload" || state === "owed" || state === "reading";

    if (
      !archived &&
      url &&
      isUnread &&
      (await claimSetupUse(tx, { limit: "rereadsADay", organizationId }))
    ) {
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
  audience: z.enum(BrandDocumentAudience),
  origin: z.enum(BrandDocumentOrigin).exclude(["upload"]),
  title,
});

/** A domain the company proved once counts for every address it connects there. */
async function findProof(
  tx: TransactionClient,
  { organizationId, row }: { organizationId: string; row: z.infer<typeof newDocumentRow> },
) {
  const domain = toRegistrableDomain(row.url);

  return row.audience === "public" && domain
    ? tx.query.brandDocuments.findFirst({
        columns: { proof: true, provedAt: true, provedDomain: true },
        orderBy: { provedAt: "desc" },
        where: { organizationId, provedDomain: domain },
      })
    : null;
}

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

    // Asked again as it's added, so two at once never both find the address free.
    await lockBrandProducts(db, organizationId);

    if ((await isInSetup(organizationId, db)) && !(await hasSetupRoom(organizationId, db))) {
      return { problem: "Publish your page or subscribe to add more sources." };
    }

    const same = await findSameAddress({ audience, organizationId, url: address.url }, db);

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
  table: "brand_documents",
  teams: {
    rules:
      "create: { url, title? } adds a website, a section of one or a GitHub folder to read. Nothing is written from it until a course names it. A file is uploaded in Zoonk.",
  },
  toFields: ({ origin: _origin, ...fields }) => fields,
  undo: documentArchive.undoCreate,
  unit: (id) => ({ id, kind: "brandDocument" }),
  write: async (tx, { id, organizationId, row }, { deciderId }) => {
    await tx
      .insert(tables.brandDocuments)
      .values({ ...row, ...(await findProof(tx, { organizationId, row })), id, organizationId });

    await oweReading({ deciderId, documentId: id, tx });
  },
});
