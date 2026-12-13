import { type ContentFixUnit } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { MAX_BATCH_FIXES } from "./batches";
import { examGraphEffect, languageGraphEffect } from "./graph-effects";
import { FIX_HANDLERS } from "./handlers/registry";

const MAX_REASON_LENGTH = 2000;

const idSchema = uuidSchema();
const reasonSchema = z.string().trim().min(1).max(MAX_REASON_LENGTH);
const feedbackSchema = idSchema.meta({ description: "The learner report this fix answers" });

const changesSchema = z
  .array(
    z
      .looseObject({
        id: idSchema
          .or(z.record(z.string(), idSchema))
          .meta({
            description: "The row's id, or a lesson row's key such as { lessonId, wordId }",
          }),
        model: z.string(),
      })
      .meta({ description: "{ model, id, <operation> }, as pnpm zoonk staff models lists them" }),
  )
  .min(1);

const batchFixSchema = z.strictObject({
  changes: changesSchema,
  feedbackId: feedbackSchema.optional(),
  reason: reasonSchema.optional().meta({ description: "This fix's own reason, if it differs" }),
});

export const contentFixProposalSchema = z
  .strictObject({
    changes: changesSchema.optional().meta({ description: "One fix's changes" }),
    feedbackId: feedbackSchema.optional(),
    fixes: z
      .array(batchFixSchema)
      .min(1)
      .max(MAX_BATCH_FIXES)
      .optional()
      .meta({ description: "A batch: fixes reviewed and approved together, each applied alone" }),
    reason: reasonSchema.meta({ description: "Why the content is wrong, in the proposer's words" }),
  })
  .refine((proposal) => (proposal.changes === undefined) !== (proposal.fixes === undefined), {
    error: "Send changes for one fix or fixes for a batch, not both.",
  })
  .meta({ id: "ContentFixProposal" });

function isOneTarget(target: { batchId?: string; fixId?: string }): boolean {
  return (target.batchId === undefined) !== (target.fixId === undefined);
}

const ONE_TARGET = { message: "Name one fixId or one batchId." };

export const contentFixRevertSchema = z
  .strictObject({
    batchId: idSchema.optional().meta({ description: "Revert every applied fix of this batch" }),
    fixId: idSchema.optional(),
    reason: reasonSchema,
  })
  .refine(isOneTarget, ONE_TARGET)
  .meta({ id: "ContentFixRevert" });

export const contentFixWithdrawalSchema = z
  .strictObject({
    batchId: idSchema
      .optional()
      .meta({ description: "Withdraw every fix of this batch that still waits for review" }),
    fixId: idSchema.optional(),
  })
  .refine(isOneTarget, ONE_TARGET)
  .meta({ id: "ContentFixWithdrawal" });

const storedChangeSchema = z.union(FIX_HANDLERS.map((handler) => handler.stored));

export type StoredChange = z.infer<typeof storedChangeSchema>;

/** `ContentFix.changes`: what the server read before each change and what it writes. */
export const contentFixChangesSchema = z
  .array(storedChangeSchema)
  .meta({ id: "ContentFixChanges" });

const screenModelSchema = z.enum(["Step", "StepVariant"]);

const effectSchema = z.discriminatedUnion("kind", [
  z.object({ id: idSchema, kind: z.literal("structureAddressKept") }),
  z.object({ kind: z.literal(examGraphEffect.kind) }),
  z.object({ kind: z.literal(languageGraphEffect.kind) }),
  z.object({ count: z.int(), kind: z.literal("optionPicturesUnlinked"), stepId: idSchema }),
  z.object({ id: idSchema, kind: z.literal("itemSetReplaced"), replacementId: idSchema }),
  z.object({ id: idSchema, kind: z.literal("itemSetRestored") }),
  z
    .object({
      chapterId: idSchema.optional(),
      kind: z.literal("mindMapRedrawOwed"),
      mindMapId: idSchema.optional(),
    })
    .meta({ description: "The map of `chapterId`, or the topic map `mindMapId`, is drawn again" }),
  z.object({ kind: z.literal("planChanged"), lessonId: idSchema }),
  z
    .object({ kind: z.literal("lessonVersion"), lessonId: idSchema })
    .meta({ description: "Learners who open the lesson next get the fixed version" }),
  z
    .object({ count: z.int(), kind: z.literal("answerExplanationsDeleted"), stepId: idSchema })
    .meta({ description: "Explanations of wrong answers written from the old screen are deleted" }),
  z
    .object({ count: z.int(), kind: z.literal("tutorAnswersDeleted"), stepId: idSchema })
    .meta({ description: "Tutor answers shared from the old screen are deleted" }),
  z
    .object({ count: z.int(), kind: z.literal("variantsKept"), stepId: idSchema })
    .meta({
      description:
        "The screen's versions for a field or tool keep their content; set them in the fix to change them",
    }),
  z
    .object({ id: idSchema, kind: z.literal("answerKeyChanged"), model: screenModelSchema })
    .meta({ description: "Which answer counts as right changes" }),
  z
    .object({ id: idSchema, kind: z.literal("questionChanged"), model: screenModelSchema })
    .meta({ description: "The question or options learners read change" }),
  z
    .object({ kind: z.literal("marksKept"), lessonId: idSchema })
    .meta({ description: "The lesson's idea marks, icons and maps stay as they were drawn" }),
  z
    .object({ kind: z.literal("screenLeftOut"), stepId: idSchema })
    .meta({ description: "A question about the detached numbered picture is no longer asked" }),
  z
    .object({ itemId: idSchema, kind: z.literal("itemRetired") })
    .meta({ description: "New practice skips the item; what already holds it keeps it" }),
  z
    .object({ itemId: idSchema, kind: z.literal("itemRestored") })
    .meta({ description: "New practice can pick the item again" }),
  z
    .object({ count: z.int(), itemId: idSchema, kind: z.literal("itemExplanationsDeleted") })
    .meta({
      description: "Explanations of wrong answers written from the old question are deleted",
    }),
  z
    .object({ itemId: idSchema, kind: z.literal("itemReplaced"), replacementId: idSchema })
    .meta({
      description:
        "New practice asks the replacement; answers, history and mistakes stay with the retired original, whose mistakes no longer replay",
    }),
  z
    .object({
      answerKeys: z.array(z.string()),
      kind: z.literal("levelTestChanged"),
      questions: z.array(z.string()),
      speaking: z.array(z.string()),
    })
    .meta({
      description:
        "The level test questions whose words change, those whose right option changes, and the levels whose sentence to say changes",
    }),
  z
    .object({
      id: idSchema,
      kind: z.literal("slugKept"),
      model: z.enum(["Course", "Chapter", "Lesson"]),
    })
    .meta({ description: "The title changes but the address keeps its old slug" }),
  z
    .object({ id: idSchema, kind: z.literal("voiceOwed"), model: z.enum(["Word", "Sentence"]) })
    .meta({
      description:
        "A clip of the new text is recorded before the fix can be approved; approving writes both",
    }),
  z
    .object({
      guides: z.int(),
      kind: z.literal("vocabularyMerged"),
      learners: z.int(),
      links: z.int(),
      reviews: z.int(),
      sourceText: z.string(),
      steps: z.int(),
      targetText: z.string(),
    })
    .meta({
      description:
        "A Latin Serbian duplicate is deleted and its references move to the Cyrillic twin",
    }),
  z
    .object({ kind: z.literal("lessonsUpdated"), lessonIds: z.array(idSchema) })
    .meta({
      description: "Every lesson showing the word or sentence is updated right after approval",
    }),
  z
    .object({ kind: z.literal("spokenScreensCopied"), stepIds: z.array(idSchema) })
    .meta({
      description: "Spoken screens copy the sentence's new text, translation or romanization",
    }),
  z
    .object({ kind: z.literal("sentenceOrdersOwed"), lessonIds: z.array(idSchema) })
    .meta({
      description:
        "The lessons' other accepted word orders are cleared and written again right after approval",
    }),
  z
    .object({
      kind: z.literal("distractorsLikeTranslations"),
      texts: z.array(z.string()),
      wordId: idSchema,
    })
    .meta({
      description:
        "Wrong options on the word's translation screen match the lesson's translations; check they're in the word's language",
    }),
  z
    .object({ count: z.int(), kind: z.literal("pronunciationsKept"), wordId: idSchema })
    .meta({
      description: "The word's pronunciation guides stay; set them in the fix to change them",
    }),
]);

export type ContentFixEffect = z.infer<typeof effectSchema>;

/** `ContentFix.effects`: what approving also does. */
const contentFixEffectsSchema = z.array(effectSchema).meta({ id: "ContentFixEffects" });

export function readContentFixEffects({
  effects,
  unit,
}: {
  effects: unknown;
  unit: ContentFixUnit;
}): ContentFixEffect[] {
  return contentFixEffectsSchema
    .parse(effects)
    .map((effect) =>
      unit === "examSkillGraph" && effect.kind === languageGraphEffect.kind
        ? { kind: examGraphEffect.kind }
        : effect,
    );
}
