import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { shouldOmitNumberedPicture } from "../../lesson-player/picture-policy";
import { PICTURE_REDRAWS } from "../../library/media/removed-pictures";
import { type FixScope } from "../_utils/fix-scope";
import { NOT_CURRENT_SCREEN, type Resolution, refuse } from "../_utils/resolved-change";
import { defineFixHandler, idSchema } from "./fix-handler";
import { readableByItsLearners } from "./lesson-screens/references";

type PictureStored<Op extends "attachPicture" | "detachPicture"> = {
  id: string;
  mediaAssetId: string;
  model: "Step";
  op: Op;
};

/** Takes the picture off this screen alone; the drawing and its other screens keep it. */
async function resolvePictureDetach(
  db: TransactionClient,
  id: string,
): Promise<Resolution<PictureStored<"detachPicture">>> {
  const step = await db.query.steps.findFirst({
    columns: {
      content: true,
      kind: true,
      lessonId: true,
      mediaAssetId: true,
      retiredAt: true,
      staged: true,
    },
    where: { id },
  });

  if (!step) {
    return refuse(`No Step with id ${id}.`);
  }

  if (step.retiredAt || step.staged) {
    return refuse(NOT_CURRENT_SCREEN);
  }

  if (!step.mediaAssetId) {
    return refuse("This screen shows no picture to detach.");
  }

  const leftOut = shouldOmitNumberedPicture({
    content: step.content,
    imageAvailable: false,
    imagePending: false,
    kind: step.kind,
  });

  return {
    effects: leftOut ? [{ kind: "screenLeftOut", stepId: id }] : [],
    ok: true,
    stored: { id, mediaAssetId: step.mediaAssetId, model: "Step", op: "detachPicture" },
    unit: { id: step.lessonId, kind: "lesson" },
  };
}

/** Reverts a detached picture: the same drawing goes back while the screen still has none. */
async function resolvePictureAttach(
  db: TransactionClient,
  { id, mediaAssetId }: { id: string; mediaAssetId: string },
  scope: FixScope,
): Promise<Resolution<PictureStored<"attachPicture">>> {
  const step = await db.query.steps.findFirst({
    columns: {
      lessonId: true,
      mediaAssetId: true,
      pictureRemovedAt: true,
      retiredAt: true,
      staged: true,
    },
    where: { id },
    with: { lesson: { columns: { visibility: true } } },
  });

  if (!step) {
    return refuse(`No Step with id ${id}.`);
  }

  if (step.retiredAt || step.staged) {
    return refuse(NOT_CURRENT_SCREEN);
  }

  if (step.mediaAssetId || !step.pictureRemovedAt) {
    return refuse("This screen's picture is no longer detached.");
  }

  const asset = await db.query.mediaAssets.findFirst({
    columns: { id: true },
    where: {
      ...readableByItsLearners({ scope, teamOnly: step.lesson.visibility === "private" }),
      id: mediaAssetId,
    },
  });

  if (!asset) {
    return refuse("The picture this screen showed no longer exists.");
  }

  return {
    effects: [],
    ok: true,
    stored: { id, mediaAssetId, model: "Step", op: "attachPicture" },
    unit: { id: step.lessonId, kind: "lesson" },
  };
}

const pictureStored = <Op extends "attachPicture" | "detachPicture">(op: Op) =>
  z.object({ id: idSchema, mediaAssetId: idSchema, model: z.literal("Step"), op: z.literal(op) });

const pictureTarget = ({ id }: { id: string }) => [{ id, model: "Step", part: "picture" }];

export const stepAttachPicture = defineFixHandler({
  apply: async (tx, stored, { now }) => {
    foundRow(
      await tx
        .update(tables.steps)
        .set({ mediaAssetId: stored.mediaAssetId, pictureAvailableAt: now, pictureRemovedAt: null })
        .where(eq(tables.steps.id, stored.id))
        .returning({ id: tables.steps.id }),
    );
  },
  audience: "everyone",
  model: "Step",
  named: ({ id }: { id: string }) => id,
  op: "attachPicture",
  resolve: (db, proposed: { id: string; mediaAssetId: string }, scope) =>
    resolvePictureAttach(db, proposed, scope),
  revert: (db, stored) => resolvePictureDetach(db, stored.id),
  stored: pictureStored("attachPicture"),
  table: "library_steps",
  targets: pictureTarget,
  toProposed: ({ id, mediaAssetId }) => ({ id, mediaAssetId }),
});

export const stepDetachPicture = defineFixHandler({
  apply: async (tx, stored, { now }) => {
    // A picture staff took off is wrong for its screen, so the daily sweep never draws it again.
    foundRow(
      await tx
        .update(tables.steps)
        .set({
          mediaAssetId: null,
          pictureAvailableAt: null,
          pictureRedraws: PICTURE_REDRAWS,
          pictureRemovedAt: now,
        })
        .where(eq(tables.steps.id, stored.id))
        .returning({ id: tables.steps.id }),
    );
  },
  audience: "everyone",
  model: "Step",
  op: "detachPicture",
  proposal: {
    rules: "{ model: 'Step', id, detachPicture: true } takes the picture off this screen alone.",
    schema: z.strictObject({
      detachPicture: z.literal(true),
      id: idSchema,
      model: z.literal("Step"),
    }),
  },
  resolve: (db, proposed) => resolvePictureDetach(db, proposed.id),
  revert: (db, stored, _context, scope) =>
    resolvePictureAttach(db, { id: stored.id, mediaAssetId: stored.mediaAssetId }, scope),
  stored: pictureStored("detachPicture"),
  table: "library_steps",
  targets: pictureTarget,
  toProposed: ({ id }) => ({ detachPicture: true as const, id, model: "Step" as const }),
});
