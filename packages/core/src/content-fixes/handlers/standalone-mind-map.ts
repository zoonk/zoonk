import { mindMapStructureSchema } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { type MindMap, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { after as afterResponse } from "next/server";
import { z } from "zod";
import { startMindMapRedraw } from "../../follow-ups/follow-up-starter";
import { getMindMapIdentityKey } from "../../library/identity/kinds/mind-map-identity";
import {
  type Json,
  PRIVATE_CONTENT,
  type Resolution,
  changedFields,
  refuse,
  toJson,
} from "../_utils/resolved-change";
import {
  type FieldChange,
  type FixContext,
  defineFixHandler,
  fieldChangeSchema,
  fieldTargets,
  idSchema,
  setFieldsSchema,
  toRevertedSet,
  toSetProposal,
} from "./fix-handler";
import { NO_PICTURE, RUNNING_MAP, checkOutline, pictureSchema } from "./mind-map";

const MODEL = "MindMap";

/** Readers show only a picture that passed its word check, so a restored picture keeps that mark. */
const mapPictureSchema = pictureSchema.extend({ imageChecked: z.boolean() });

type Picture = z.infer<typeof mapPictureSchema>;

/** Null when the outline is unchanged; otherwise as on a chapter's map. */
const pictureChangeSchema = z
  .object({ after: mapPictureSchema.nullable(), before: mapPictureSchema })
  .nullable();

type Stored = {
  fields: FieldChange[];
  id: string;
  model: typeof MODEL;
  op: "set";
  picture: z.infer<typeof pictureChangeSchema>;
};

type Proposed = {
  id: string;
  model: typeof MODEL;
  /** Only a revert sends it: the picture its old outline had. */
  restoredPicture?: Picture;
  set: Record<string, Json>;
};

const setSchema = z.strictObject({
  structure: mindMapStructureSchema.optional(),
  title: z.string().trim().min(1).optional(),
});

async function loadMap(db: TransactionClient, id: string) {
  const row = await db.query.mindMaps.findFirst({ where: { id } });

  if (!row) {
    return { problem: `No ${MODEL} with id ${id}.` };
  }

  if (row.ownerId || row.visibility !== "public") {
    return { problem: PRIVATE_CONTENT };
  }

  if (row.status === "running") {
    return { problem: RUNNING_MAP };
  }

  if (row.status !== "completed") {
    return { problem: "Only a finished map has a page to fix." };
  }

  return { row };
}

async function findTitleProblem({
  db,
  id,
  language,
  title,
}: {
  db: TransactionClient;
  id: string;
  language: string;
  title: string;
}): Promise<string | null> {
  const holder = await db.query.mindMaps.findFirst({
    columns: { id: true },
    where: { identityKey: getMindMapIdentityKey(title), language },
  });

  return holder && holder.id !== id
    ? `Another map in this language already has this title: ${holder.id}.`
    : null;
}

function toPicture(row: MindMap): Picture {
  return { ...pictureSchema.parse(row), imageChecked: row.imageCheckedAt !== null };
}

async function resolve(
  db: TransactionClient,
  { id, restoredPicture, set }: Proposed,
): Promise<Resolution<Stored>> {
  const { problem, row } = await loadMap(db, id);

  if (problem !== undefined) {
    return refuse(problem);
  }

  const parsed = setSchema.safeParse(set);

  if (!parsed.success) {
    return refuse(parsed.error.message);
  }

  const { structure, title } = parsed.data;

  const outlineProblem = structure
    ? checkOutline({ after: structure, before: row.structure })
    : null;

  if (outlineProblem) {
    return refuse(outlineProblem);
  }

  const titleProblem = title
    ? await findTitleProblem({ db, id, language: row.language, title })
    : null;

  if (titleProblem) {
    return refuse(titleProblem);
  }

  const fields = changedFields({ structure: toJson(row.structure), title: row.title }, [
    ...(structure ? [["structure", toJson(structure)] as const] : []),
    ...(title ? [["title", title] as const] : []),
  ]);

  if (fields.length === 0) {
    return refuse("These values are already stored.");
  }

  const picture = fields.some((field) => field.field === "structure")
    ? { after: restoredPicture ?? null, before: toPicture(row) }
    : null;

  return {
    effects: picture && !picture.after ? [{ kind: "mindMapRedrawOwed", mindMapId: id }] : [],
    ok: true,
    stored: { fields, id, model: MODEL, op: "set", picture },
    unit: { id, kind: "mindMap" },
  };
}

function toPictureColumns({ imageChecked, ...picture }: Picture, now: Date) {
  return { ...picture, imageCheckedAt: imageChecked ? now : null };
}

async function apply(tx: TransactionClient, stored: Stored, context: FixContext): Promise<void> {
  const field = (name: string) => stored.fields.find((change) => change.field === name)?.after;
  const title = z.string().optional().parse(field("title"));
  const restored = stored.picture?.after;
  const redraw = stored.picture !== null && !restored;

  foundRow(
    await tx
      .update(tables.mindMaps)
      .set({
        ...(title !== undefined && {
          identityKey: getMindMapIdentityKey(title),
          normalizedTitle: normalizeString(title),
          title,
        }),
        ...(stored.picture && {
          ...(restored
            ? toPictureColumns(restored, context.now)
            : { ...NO_PICTURE, imageCheckedAt: null }),
          redrawAttempts: 0,
          redrawOwedAt: redraw ? context.now : null,
          runId: null,
          status: "completed",
          structure: mindMapStructureSchema.parse(field("structure")),
        }),
      })
      .where(eq(tables.mindMaps.id, stored.id))
      .returning({ id: tables.mindMaps.id }),
  );

  if (redraw) {
    afterResponse(() => startMindMapRedraw({ mindMapId: stored.id }));
  }
}

export const standaloneMindMapSet = defineFixHandler({
  apply,
  model: MODEL,
  op: "set",
  proposal: {
    fields: ["structure", "title"],
    rules:
      "Finished public topic maps only; a private map is one learner's. A new title keeps the page's address and must not be another map's title in the same language. A new outline keeps branches, points, comparison columns and drawing descriptions, and a durable workflow redraws the picture while the page shows the new outline. A revert puts the old outline's picture back with no redraw.",
    schema: z.strictObject({ id: idSchema, model: z.literal(MODEL), set: setFieldsSchema }),
  },
  resolve,
  revert: (db, stored) =>
    resolve(db, { ...toRevertedSet(stored), restoredPicture: stored.picture?.before }),
  stored: z.object({
    fields: z.array(fieldChangeSchema).min(1),
    id: idSchema,
    model: z.literal(MODEL),
    op: z.literal("set"),
    picture: pictureChangeSchema,
  }),
  table: "mind_maps",
  targets: (stored) => [
    ...fieldTargets(stored),
    ...(stored.picture ? [{ id: stored.id, model: MODEL, part: "picture" }] : []),
  ],
  toProposed: (stored) => ({
    ...toSetProposal(stored),
    restoredPicture: stored.picture?.after ?? undefined,
  }),
});
