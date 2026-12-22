import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, sql } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { owedClipsData } from "../../library/lessons/screen-clips";
import { type Json, type Resolution, refuse, toJson } from "../_utils/resolved-change";
import { bankedCheckRef, screenSelect, syncStepCheckQuestion } from "./check-question";
import { defineFixHandler, fieldChangeSchema, idSchema } from "./fix-handler";
import { prepareOptions } from "./option-collections";

const pictureSchema = z.object({ mediaAssetId: idSchema, optionId: z.string() });

const storedSchema = z.object({
  checkItemId: idSchema.optional(),
  fields: z.array(fieldChangeSchema),
  id: idSchema,
  mintedIds: z.array(z.string()),
  model: z.literal("Step"),
  op: z.literal("setOptions"),
  pictures: z.array(pictureSchema),
  restorePictures: z.array(pictureSchema),
});

type Stored = z.infer<typeof storedSchema>;

type Proposed = {
  id: string;
  setOptions: { content: Json };
  allowedIds?: string[];
  restorePictures?: Stored["pictures"];
};

async function resolve(db: TransactionClient, proposed: Proposed): Promise<Resolution<Stored>> {
  const step = await db.step.findUnique({
    select: { ...screenSelect, content: true },
    where: { id: proposed.id },
  });

  if (!step) {
    return refuse(`No Step with id ${proposed.id}.`);
  }

  const stepId = proposed.id;
  const before = toJson(step.content);

  if (step.staged || step.retiredAt || step.item?.format === "numeric") {
    return refuse("Only a current screen without a numeric bank Item supports setOptions.");
  }

  const result = prepareOptions(
    step.kind,
    before,
    proposed.setOptions.content,
    proposed.allowedIds ?? [],
  );

  if ("problem" in result) {
    return refuse(result.problem ?? "Invalid options.");
  }

  if (isDeepStrictEqual(before, result.after)) {
    return refuse("These options are already stored.");
  }

  const restoredAssets = proposed.restorePictures?.map((picture) => picture.mediaAssetId) ?? [];

  const available = await db.mediaAsset.count({
    where: { id: { in: [...new Set(restoredAssets)] }, visibility: "public" },
  });

  if (available !== new Set(restoredAssets).size) {
    return refuse("An option picture's asset no longer exists or is not public.");
  }

  const [pictures, explanations, tutorAnswers] = await Promise.all([
    db.stepOptionPicture.findMany({
      select: { mediaAssetId: true, optionId: true },
      where: { optionId: { in: result.removedIds }, stepId },
    }),
    db.answerExplanation.count({ where: { stepId } }),
    db.tutorSharedAnswer.count({ where: { stepId } }),
  ]);

  return {
    effects: [
      { id: proposed.id, kind: "answerKeyChanged", model: "Step" },
      { kind: "marksKept", lessonId: step.lessonId },
      ...(pictures.length > 0
        ? [{ count: pictures.length, kind: "optionPicturesUnlinked" as const, stepId }]
        : []),
      ...(explanations
        ? [{ count: explanations, kind: "answerExplanationsDeleted" as const, stepId }]
        : []),
      ...(tutorAnswers
        ? [{ count: tutorAnswers, kind: "tutorAnswersDeleted" as const, stepId }]
        : []),
    ],
    ok: true,
    stored: {
      ...bankedCheckRef(step),
      fields: [{ after: result.after, before, field: "content" }],
      id: proposed.id,
      mintedIds: [...new Set([...result.mintedIds, ...(proposed.allowedIds ?? [])])],
      model: "Step",
      op: "setOptions",
      pictures,
      restorePictures: proposed.restorePictures ?? [],
    },
    unit: { id: step.lessonId, kind: "lesson" },
  };
}

export const stepSetOptions = defineFixHandler({
  apply: async (tx, stored) => {
    const content = stored.fields[0]?.after;

    if (!isJsonObject(content)) {
      throw new Error("Missing screen content");
    }

    const updated = await tx.step.update({
      data: { content, ...owedClipsData(content) },
      where: { id: stored.id },
    });

    const stepId = updated.id;
    await tx.answerExplanation.deleteMany({ where: { stepId } });
    await tx.tutorSharedAnswer.deleteMany({ where: { stepId } });

    await syncStepCheckQuestion(tx, updated);

    await tx.stepOptionPicture.deleteMany({
      where: { optionId: { in: stored.pictures.map((picture) => picture.optionId) }, stepId },
    });

    await tx.stepOptionPicture.createMany({
      data: stored.restorePictures.map((picture) => ({ ...picture, stepId })),
    });
  },
  audience: "everyone",
  model: "Step",
  named: ({ id }: Proposed) => id,
  op: "setOptions",
  planRoots: ({ checkItemId }) => ({ itemIds: checkItemId ? [checkItemId] : [] }),
  proposal: {
    rules:
      "Send { setOptions: { content } } with the whole screen. Kept options change only isCorrect; new options omit id. Picture-option additions are unsupported.",
    schema: z.strictObject({
      id: idSchema,
      model: z.literal("Step"),
      setOptions: z.strictObject({ content: z.json() }),
    }),
  },
  resolve,
  revert: (db, stored) => {
    const content = stored.fields[0]?.before ?? null;
    const groups = isJsonObject(content) ? collectContentIds(content) : [];

    return resolve(db, {
      allowedIds: groups,
      id: stored.id,
      restorePictures: stored.pictures,
      setOptions: { content },
    });
  },
  stored: storedSchema,
  table: sql`library_steps`,
  targets: ({ id }) => [{ id, model: "Step", part: "content" }],
  toProposed: (stored) => ({
    allowedIds: stored.mintedIds,
    id: stored.id,
    restorePictures: stored.restorePictures,
    setOptions: { content: stored.fields[0]?.after ?? null },
  }),
});

function collectContentIds(value: Json): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((entry) => collectContentIds(entry));
  }

  if (!isJsonObject(value)) {
    return [];
  }

  return [
    ...(typeof value.id === "string" ? [value.id] : []),
    ...Object.values(value).flatMap((entry) => collectContentIds(entry)),
  ];
}
