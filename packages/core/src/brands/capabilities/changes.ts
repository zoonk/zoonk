import "server-only";
import { ContentFixStatus, ContentFixUnit } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { COMPANY_MODELS } from "../../content-fixes/handlers/registry";
import { brandChangesSchema, brandUndoFields } from "../changes/contract";
import { withdrawBrandChanges } from "../changes/decide-brand-changes";
import { getBrandChangeReview } from "../changes/get-brand-change-review";
import { listBrandChanges } from "../changes/list-brand-changes";
import {
  checkBrandChanges,
  proposeBrandChanges,
  proposeBrandUndo,
} from "../changes/propose-brand-changes";
import { getBrandReviewUrl } from "../changes/review-url";
import { type CapabilityRefusal, defineCapability } from "./define-capability";

const batchIdSchema = uuidSchema().meta({ description: "The batchId propose_changes answered" });

const statusSchema = z
  .enum(ContentFixStatus)
  .meta({
    description:
      "proposed: waiting for a person. approved: being applied. applied: published. stale: the content changed first, so nothing did. rejected, withdrawn: closed, nothing changed",
  });

const NO_CHANGES = { message: "Nothing of yours has that batchId.", status: "notFound" } as const;

/** The runner checked the person, company and plan first, so what's left is about the request. */
function toRefusal(result: { message?: string; status: string }): CapabilityRefusal {
  if (result.status === "tooManyWaiting") {
    return { status: "tooManyWaiting" };
  }

  return result.status === "invalid"
    ? { message: result.message ?? "Nothing was stored.", status: "invalid" }
    : { message: result.message ?? NO_CHANGES.message, status: "notFound" };
}

const proposedSchema = z.object({
  approveAt: z
    .url()
    .meta({ description: "Give this to the person: it's where they read and approve the changes" }),
  batchId: uuidSchema(),
  published: z.literal(false).meta({ description: "Nothing changed yet" }),
});

function toProposed(result: Awaited<ReturnType<typeof proposeBrandChanges>>) {
  return result.status === "proposed"
    ? {
        data: { approveAt: result.reviewUrl, batchId: result.batchId, published: false as const },
        status: "ok" as const,
      }
    : toRefusal(result);
}

const operationSchema = z.object({
  example: z.json().optional(),
  fields: z.array(z.string()).readonly(),
  operation: z.string(),
  rules: z.string(),
});

export const describeChanges = defineCapability({
  command: "changes options",
  description:
    "Everything that can be changed, by model: each operation's rules, fields and an example. A lesson's screen is a Step, and its practice question an Item. Read the models you need before check_changes or propose_changes.",
  effect: "read",
  input: z.strictObject({
    models: z
      .string()
      .optional()
      .meta({ description: "Only these, by comma, such as Course,Lesson; all when left out" }),
  }),
  name: "describe_changes",
  output: z.object({
    models: z.array(z.object({ model: z.string(), operations: z.array(operationSchema) })),
  }),
  path: "/change-options",
  role: "member",
  run: async (_actor, { models }) => {
    const asked = models?.split(",").map((model) => model.trim());
    const unknown = asked?.find((model) => !COMPANY_MODELS.has(model));

    if (unknown !== undefined) {
      const known = [...COMPANY_MODELS.keys()].toSorted().join(", ");
      return { message: `No model ${unknown}. There's ${known}.`, status: "invalid" };
    }

    return {
      data: {
        models: [...COMPANY_MODELS]
          .filter(([model]) => !asked || asked.includes(model))
          .map(([model, operations]) => ({ model, operations })),
      },
      status: "ok",
    };
  },
  summary: "What can change, and how",
  title: "What can change",
});

export const checkChanges = defineCapability({
  command: "changes check",
  description:
    "Says what changes would do, storing nothing. Use it to fix a mistake before propose_changes, with the same input.",
  effect: "read",
  input: brandChangesSchema,
  method: "POST",
  name: "check_changes",
  output: z.object({
    fixes: z.array(
      z.object({
        changes: z.json().meta({ description: "What each field holds before and after" }),
        effects: z.json().meta({ description: "What else happens when it's approved" }),
        reason: z.string(),
        unit: z.enum(ContentFixUnit),
      }),
    ),
  }),
  path: "/change-checks",
  role: "member",
  run: async ({ organizationId }, input) => {
    const result = await checkBrandChanges({ input, organizationId });

    return result.status === "checked"
      ? {
          data: {
            fixes: result.fixes.map(({ changes, effects, reason, unit }) => ({
              changes: z.json().parse(changes),
              effects: z.json().parse(effects),
              reason,
              unit,
            })),
          },
          status: "ok",
        }
      : toRefusal(result);
  },
  summary: "What changes would do, storing nothing",
  title: "Check changes",
});

export const proposeChanges = defineCapability({
  command: "changes propose",
  description:
    "Suggests changes to the company's page, products, courses, chapters, lessons, screens, documents or job openings. Nothing changes until an admin approves them with a passkey at approveAt: always give the person that link. Put everything one request needs in one call, and send a requestKey so a retry never suggests it twice.",
  effect: "propose",
  input: brandChangesSchema,
  method: "POST",
  name: "propose_changes",
  output: proposedSchema,
  path: "/changes",
  role: "member",
  run: async ({ organizationId }, input) =>
    toProposed(await proposeBrandChanges({ input, organizationId })),
  summary: "Suggest changes for an admin to approve",
  title: "Suggest changes",
});

export const undoChanges = defineCapability({
  command: "changes undo",
  description:
    "Suggests putting back what published changes replaced. It waits for approval like any change, and leaves alone anything edited since.",
  effect: "propose",
  input: z.strictObject({ batchId: batchIdSchema, ...brandUndoFields }),
  method: "POST",
  name: "undo_changes",
  output: proposedSchema,
  path: "/changes/{batchId}/undo",
  role: "member",
  run: async ({ organizationId }, input) =>
    toProposed(await proposeBrandUndo({ input, organizationId })),
  summary: "Suggest putting back what changes replaced",
  title: "Suggest an undo",
});

export const withdrawChanges = defineCapability({
  command: "changes withdraw",
  description:
    "Takes back changes this person or their tools suggested that nobody approved yet. Published ones stay.",
  destructive: true,
  effect: "propose",
  input: z.strictObject({ batchId: batchIdSchema }),
  method: "POST",
  name: "withdraw_changes",
  output: z.object({ statuses: z.array(statusSchema), withdrawn: z.int() }),
  path: "/changes/{batchId}/withdraw",
  role: "member",
  run: async ({ organizationId }, { batchId }) => {
    const result = await withdrawBrandChanges({ batchId, organizationId });

    return result.status === "decided"
      ? {
          data: {
            statuses: [...new Set(result.fixes.map((fix) => fix.status))],
            withdrawn: result.closed,
          },
          status: "ok",
        }
      : NO_CHANGES;
  },
  summary: "Take back suggestions nobody approved yet",
  title: "Withdraw changes",
});

const changedSchema = z.array(
  z.object({
    title: z.string().nullable().meta({ description: "null for the page or the company itself" }),
    unit: z.enum(ContentFixUnit),
  }),
);

export const listChanges = defineCapability({
  command: "changes",
  description:
    "Suggested and past changes, newest first: what waits for approval, or everything that happened, and who asked for it.",
  effect: "read",
  input: z.strictObject({
    after: uuidSchema().optional().meta({ description: "The `next` of the page before" }),
    show: z.enum(["waiting", "history"]).default("waiting"),
  }),
  name: "list_changes",
  open: true,
  output: z.object({
    changes: z.array(
      z.object({
        approveAt: z.url().nullable(),
        at: z.iso.datetime(),
        batchId: uuidSchema().nullable().meta({ description: "null for a correction Zoonk made" }),
        by: z.string().nullable(),
        changed: changedSchema,
        reason: z.string(),
        statuses: z.array(statusSchema),
        undone: z.boolean(),
        via: z.string().nullable().meta({ description: "The AI tool that suggested it" }),
      }),
    ),
    next: z
      .string()
      .nullable()
      .meta({ description: "Send it as `after` for more; null when this is all" }),
  }),
  path: "/changes",
  role: "member",
  run: async ({ organizationId }, input) => {
    const result = await listBrandChanges({ ...input, organizationId });

    return result.status === "ready"
      ? {
          data: {
            changes: result.changes.map((change) => ({
              approveAt: change.reviewUrl,
              at: change.at.toISOString(),
              batchId: change.batchId,
              by: change.proposer?.name ?? null,
              changed: change.changed,
              reason: change.reason,
              statuses: change.statuses,
              undone: change.undone,
              via: change.via,
            })),
            next: result.next,
          },
          status: "ok",
        }
      : NO_CHANGES;
  },
  summary: "Changes waiting, or everything that happened",
  title: "Changes",
});

export const getChanges = defineCapability({
  command: "changes status",
  description:
    "Whether suggested changes were approved. Ask when the person says they decided, not in a loop: approving can take days.",
  effect: "read",
  input: z.strictObject({ batchId: batchIdSchema }),
  name: "get_changes",
  open: true,
  output: z.object({
    approveAt: z.url().nullable().meta({ description: "null once nothing waits" }),
    batchId: uuidSchema(),
    changes: z.array(
      z.object({
        items: z.json().meta({ description: "Before and after, as the approver reads them" }),
        status: statusSchema,
        title: z.string().nullable(),
        unit: z.enum(ContentFixUnit),
      }),
    ),
    reason: z.string(),
  }),
  path: "/changes/{batchId}",
  role: "member",
  run: async ({ organizationId }, { batchId }) => {
    const review = await getBrandChangeReview({ batchId });

    if (review.status !== "ready" || review.organizationId !== organizationId) {
      return NO_CHANGES;
    }

    const isWaiting = review.changes.some((change) => change.status === "proposed");

    return {
      data: {
        approveAt: isWaiting ? getBrandReviewUrl(batchId) : null,
        batchId,
        changes: review.changes.map(({ items, status, title, unit }) => ({
          items: z.json().parse(items),
          status,
          title,
          unit,
        })),
        reason: review.reason,
      },
      status: "ok",
    };
  },
  summary: "Whether suggested changes were approved",
  title: "Status of changes",
});
