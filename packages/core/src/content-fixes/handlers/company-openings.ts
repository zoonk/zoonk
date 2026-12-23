import { type TransactionClient, sql } from "@zoonk/db";
import { BrandOpeningStatus } from "@zoonk/db/enums";
import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { webUrlSchema } from "@zoonk/utils/web-url";
import { z } from "zod";
import { type FixScope } from "../_utils/fix-scope";
import { createHandler } from "./company-create";
import { alreadyKnowSchema } from "./company-products";
import { sharedRowHandler } from "./shared-row";

const MAX_TITLE = 160;
const MAX_PLACE = 120;

const applyUrl = webUrlSchema.meta({ description: "Where people apply" });
const place = z.string().trim().min(1).max(MAX_PLACE);
const title = z.string().trim().min(1).max(MAX_TITLE);

const applicantsKnow = alreadyKnowSchema.meta({
  description:
    "In English: what someone who applies already has and can do, which new lessons start from. null when the job asks nothing of them. Lessons already written stay as they are",
});

const openingFields = {
  applicantsKnow,
  applyUrl,
  place: place.nullable(),
  status: z
    .enum(BrandOpeningStatus)
    .meta({ description: "closed: it leaves every list, and plans people started stay" }),
  team: place.nullable(),
  title,
};

export const openingSet = sharedRowHandler({
  audience: "company",
  fields: openingFields,
  load: async (db, id) => {
    const row = await db.brandOpening.findUnique({ where: { id } });

    return (
      row && {
        row: {
          applicantsKnow: row.applicantsKnow,
          applyUrl: row.applyUrl,
          place: row.place,
          status: row.status,
          team: row.team,
          title: row.title,
        },
        unit: { id, kind: "brandOpening" },
      }
    );
  },
  model: "BrandOpening",
  rules: "A job opening. Its address keeps its slug.",
  table: sql`brand_openings`,
  write: (tx, id, values) =>
    tx.brandOpening.update({
      data: { ...z.object(openingFields).partial().parse(values), editedAt: new Date() },
      where: { id },
    }),
});

/** Undoing an opening closes it, as filling it does, since people may already have a plan for it. */
async function closeOpening(db: TransactionClient, id: string, scope: FixScope) {
  return openingSet.propose(db, { id, model: "BrandOpening", set: { status: "closed" } }, scope);
}

const newOpeningFields = z.strictObject({
  applicantsKnow: applicantsKnow.optional(),
  applyUrl,
  place: place.optional(),
  team: place.optional(),
  title,
});

export const openingCreate = createHandler({
  fields: newOpeningFields,
  model: "BrandOpening",
  prepare: async (_db, { fields }) => ({ row: fields }),
  row: newOpeningFields,
  rules: "create: { title, applyUrl, place?, team?, applicantsKnow? } adds a job opening.",
  table: sql`brand_openings`,
  toFields: (row) => row,
  undo: closeOpening,
  unit: (id) => ({ id, kind: "brandOpening" }),
  write: async (tx, { id, organizationId, row }) => {
    const taken = await tx.brandOpening.findMany({
      select: { slug: true },
      where: { organizationId },
    });

    await tx.brandOpening.create({
      data: {
        ...row,
        id,
        organizationId,
        slug: pickAvailableSlug({
          base: toSlug(row.title) || "job",
          taken: taken.map((opening) => opening.slug),
        }),
      },
    });
  },
});
