import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { type Resolution, refuse } from "../_utils/resolved-change";
import { defineFixHandler, fieldChangeSchema, idSchema, planRootsSchema } from "./fix-handler";

const MODEL = "Product";
const OP = "setPicture";

const url = z.string().nullable();

const storedSchema = z.object({
  fields: z.tuple([fieldChangeSchema.extend({ after: url, before: url })]),
  id: idSchema,
  model: z.literal(MODEL),
  op: z.literal(OP),
  roots: planRootsSchema,
});

type Stored = z.infer<typeof storedSchema>;

/** One of the company's stored pictures by its id, or the address a change already checked. */
type Picture = { id: string } | { url: string | null };

async function readPicture(db: TransactionClient, picture: Picture) {
  if ("url" in picture) {
    return picture;
  }

  const asset = await db.query.mediaAssets.findFirst({
    columns: { url: true },
    where: { id: picture.id, kind: "image", ownerId: { isNull: true }, visibility: "public" },
  });

  return asset ?? { problem: `No picture anyone can see with id ${picture.id}.` };
}

async function resolvePicture(
  db: TransactionClient,
  { id, picture }: { id: string; picture: Picture },
): Promise<Resolution<Stored>> {
  const [product, found] = await Promise.all([
    db.query.products.findFirst({ columns: { archivedAt: true, imageUrl: true }, where: { id } }),
    readPicture(db, picture),
  ]);

  if (!product) {
    return refuse(`No Product with id ${id}.`);
  }

  if (product.archivedAt) {
    return refuse("This product is archived. Restore it first.");
  }

  if ("problem" in found) {
    return refuse(found.problem);
  }

  if (found.url === product.imageUrl) {
    return refuse("It has this picture already.");
  }

  return {
    effects: [],
    ok: true,
    stored: {
      fields: [{ after: found.url, before: product.imageUrl, field: OP }],
      id,
      model: MODEL,
      op: OP,
      roots: {},
    },
    unit: { id, kind: "product" },
  };
}

/**
 * The picture beside a product's name. It's named by its id, never by an address, so a page only
 * shows pictures we store.
 */
export const productPictureSet = defineFixHandler<
  typeof MODEL,
  { id: string; picture: Picture },
  Stored
>({
  apply: async (tx, { fields: [{ after }], id }) => {
    foundRow(
      await tx
        .update(tables.products)
        .set({ imageUrl: after })
        .where(eq(tables.products.id, id))
        .returning({ id: tables.products.id }),
    );
  },
  audience: "company",
  model: MODEL,
  named: ({ id, picture }) => ("id" in picture ? [id, picture.id] : id),
  op: OP,
  proposal: {
    rules: `{ model: "${MODEL}", id, ${OP}: null } takes its picture off, which leaves its first letter. A new one is added in the dashboard, or by the id of a picture of your lessons.`,
    schema: z
      .strictObject({ [OP]: idSchema.nullable(), id: idSchema, model: z.literal(MODEL) })
      .transform(({ id, setPicture }) => ({
        id,
        picture: setPicture === null ? { url: null } : { id: setPicture },
      })),
  },
  resolve: resolvePicture,
  revert: (db, { fields: [{ before }], id }) =>
    resolvePicture(db, { id, picture: { url: before } }),
  stored: storedSchema,
  table: "products",
  targets: ({ id }) => [{ id, model: MODEL, part: "picture" }],
  toProposed: ({ fields: [{ after }], id }) => ({ id, picture: { url: after } }),
});
