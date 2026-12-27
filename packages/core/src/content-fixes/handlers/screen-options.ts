import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, eq, foundRow, matching, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { owedClipsData } from "../../library/lessons/screen-clips";
import { type FixScope } from "../_utils/fix-scope";
import { type Json, type Resolution, refuse, toJson } from "../_utils/resolved-change";
import { bankedCheckRef, screenSelect, syncStepCheckQuestion } from "./check-question";
import { defineFixHandler, fieldChangeSchema, idSchema } from "./fix-handler";
import { readableByItsLearners } from "./lesson-screens/references";
import { prepareOptions } from "./option-collections";
import { deleteWrittenFromScreens, writtenFromScreen } from "./screens";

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

async function resolve(
  db: TransactionClient,
  proposed: Proposed,
  scope: FixScope,
): Promise<Resolution<Stored>> {
  const step = await db.query.steps.findFirst({
    columns: { ...screenSelect.columns, content: true },
    where: { id: proposed.id },
    with: { ...screenSelect.with },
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

  const available = await db.$count(
    tables.mediaAssets,
    matching.mediaAssets({
      ...readableByItsLearners({ scope, teamOnly: step.lesson.visibility === "private" }),
      id: { in: [...new Set(restoredAssets)] },
    }),
  );

  if (available !== new Set(restoredAssets).size) {
    return refuse("An option's picture no longer exists or this lesson can't show it.");
  }

  const [pictures, written] = await Promise.all([
    db.query.stepOptionPictures.findMany({
      columns: { mediaAssetId: true, optionId: true },
      orderBy: { optionId: "asc" },
      where: { optionId: { in: [...result.removedIds] }, stepId },
    }),
    writtenFromScreen(db, stepId),
  ]);

  return {
    effects: [
      { id: proposed.id, kind: "answerKeyChanged", model: "Step" },
      { kind: "marksKept", lessonId: step.lessonId },
      ...(pictures.length > 0
        ? [{ count: pictures.length, kind: "optionPicturesUnlinked" as const, stepId }]
        : []),
      ...written,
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

    const updated = foundRow(
      await tx
        .update(tables.steps)
        .set({ content, ...owedClipsData(content) })
        .where(eq(tables.steps.id, stored.id))
        .returning(),
    );

    const stepId = updated.id;
    await deleteWrittenFromScreens(tx, [stepId]);

    await syncStepCheckQuestion(tx, updated);

    await tx
      .delete(tables.stepOptionPictures)
      .where(
        matching.stepOptionPictures({
          optionId: { in: stored.pictures.map((picture) => picture.optionId) },
          stepId,
        }),
      );

    const rows = stored.restorePictures.map((picture) => ({ ...picture, stepId }));

    if (rows.length > 0) {
      await tx.insert(tables.stepOptionPictures).values(rows);
    }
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
  revert: (db, stored, _context, scope) => {
    const content = stored.fields[0]?.before ?? null;
    const groups = isJsonObject(content) ? collectContentIds(content) : [];

    return resolve(
      db,
      {
        allowedIds: groups,
        id: stored.id,
        restorePictures: stored.pictures,
        setOptions: { content },
      },
      scope,
    );
  },
  stored: storedSchema,
  table: "library_steps",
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
