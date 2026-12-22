import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/** A person can still read every change of a batch on one page and approve them together. */
const MAX_FIXES = 50;
const MAX_REASON = 500;
const MAX_REQUEST_KEY = 100;

const idSchema = uuidSchema();
const reason = z.string().trim().max(MAX_REASON);

const changesSchema = z
  .array(
    z
      .looseObject({ id: idSchema.optional(), model: z.string() })
      .meta({ description: "{ model, id, <operation> }, or { model, create } to add something" }),
  )
  .min(1)
  .meta({ description: "Changes to one thing: a lesson with its screens, a page, a product" });

const requestKey = z
  .string()
  .trim()
  .min(1)
  .max(MAX_REQUEST_KEY)
  .optional()
  .meta({ description: "Send the same key again to get the same batch instead of a second one" });

export const brandChangesSchema = z
  .strictObject({
    fixes: z
      .array(z.strictObject({ changes: changesSchema, reason: reason.optional() }))
      .min(1)
      .max(MAX_FIXES)
      .meta({ description: "Each is approved with the others and applied alone" }),
    reason: reason.default("").meta({ description: "Why, in one line the approver reads" }),
    requestKey,
  })
  .meta({ id: "BrandChanges" });

export type BrandChanges = z.input<typeof brandChangesSchema>;

export const brandUndoFields = { reason: reason.default(""), requestKey };

export const brandUndoSchema = z
  .strictObject({
    batchId: idSchema.optional().meta({ description: "Undo everything this batch applied" }),
    fixId: idSchema.optional(),
    ...brandUndoFields,
  })
  .refine((target) => (target.batchId === undefined) !== (target.fixId === undefined), {
    error: "Name one fixId or one batchId.",
  })
  .meta({ id: "BrandUndo" });
