import {
  type MindMapStructure,
  mindMapStructureSchema,
} from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { after as afterResponse } from "next/server";
import { z } from "zod";
import { startMindMapRedraw } from "../../follow-ups/follow-up-starter";
import { type FixScope, isPrivateTo } from "../_utils/fix-scope";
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

const MODEL = "ChapterMindMap";

export const pictureSchema = z.object({
  imageHeight: z.int().nullable(),
  imageModel: z.string().nullable(),
  imageUrl: z.string().nullable(),
  imageWidth: z.int().nullable(),
  thumbnailUrl: z.string().nullable(),
});

type Picture = z.infer<typeof pictureSchema>;

export const NO_PICTURE: Picture = {
  imageHeight: null,
  imageModel: null,
  imageUrl: null,
  imageWidth: null,
  thumbnailUrl: null,
};

/**
 * A new outline replaces the picture too. `after` is null when the outline owes a redraw, and a
 * revert puts the replaced picture back instead of drawing the old outline again.
 */
const pictureChangeSchema = z.object({ after: pictureSchema.nullable(), before: pictureSchema });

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

function drawingShape(map: MindMapStructure): string {
  return JSON.stringify([
    map.branches.map((branch) => [branch.drawing, branch.points.length]),
    map.comparison?.columns.map((column) => column.points.length) ?? null,
  ]);
}

/** A fixed outline keeps the stored one's branches, points, columns and drawing descriptions. */
export function checkOutline({
  after,
  before,
}: {
  after: MindMapStructure;
  before: unknown;
}): string | null {
  const stored = mindMapStructureSchema.safeParse(before);

  if (!stored.success) {
    return "The stored map must have a valid structure.";
  }

  return drawingShape(stored.data) === drawingShape(after)
    ? null
    : "Keep the map's structure and drawing descriptions.";
}

export const RUNNING_MAP =
  "Wait for the current mind-map run before fixing its text. If that run died, the map frees up when a learner asks for it again or its owed redraw is settled by the daily sweep.";

async function loadMap(db: TransactionClient, id: string, scope: FixScope) {
  const row = await db.query.chapterMindMaps.findFirst({
    where: { id },
    with: { chapter: { columns: { ownerId: true, visibility: true } } },
  });

  if (!row) {
    return { problem: `No ${MODEL} with id ${id}.` };
  }

  if (isPrivateTo(scope, row.chapter)) {
    return { problem: PRIVATE_CONTENT };
  }

  if (row.status === "running") {
    return { problem: RUNNING_MAP };
  }

  return { row };
}

async function resolve(
  db: TransactionClient,
  { id, restoredPicture, set }: Proposed,
  scope: FixScope,
): Promise<Resolution<Stored>> {
  const { problem, row } = await loadMap(db, id, scope);

  if (problem !== undefined) {
    return refuse(problem);
  }

  const parsed = z.strictObject({ structure: mindMapStructureSchema }).safeParse(set);

  if (!parsed.success) {
    return refuse(parsed.error.message);
  }

  const outlineProblem = checkOutline({ after: parsed.data.structure, before: row.structure });

  if (outlineProblem) {
    return refuse(outlineProblem);
  }

  const fields = changedFields({ structure: toJson(row.structure) }, [
    ["structure", toJson(parsed.data.structure)],
  ]);

  if (fields.length === 0) {
    return refuse("These values are already stored.");
  }

  const picture = { after: restoredPicture ?? null, before: pictureSchema.parse(row) };

  return {
    effects:
      picture.after || scope.kind === "company"
        ? []
        : [{ chapterId: row.chapterId, kind: "mindMapRedrawOwed" }],
    ok: true,
    stored: { fields, id, model: MODEL, op: "set", picture },
    unit: { id: row.chapterId, kind: "chapter" },
  };
}

async function apply(tx: TransactionClient, stored: Stored, context: FixContext): Promise<void> {
  const structure = stored.fields.find((field) => field.field === "structure")?.after;
  const restored = stored.picture.after;
  // A new picture is our AI's work, which no company said yes to: people read the outline instead.
  const redraws = !restored && context.writer === "staff";

  const row = foundRow(
    await tx
      .update(tables.chapterMindMaps)
      .set({
        ...(restored ?? NO_PICTURE),
        redrawAttempts: 0,
        redrawOwedAt: redraws ? context.now : null,
        runId: null,
        status: "completed",
        structure: mindMapStructureSchema.parse(structure),
      })
      .where(eq(tables.chapterMindMaps.id, stored.id))
      .returning(),
  );

  if (redraws) {
    afterResponse(() => startMindMapRedraw({ chapterId: row.chapterId }));
  }
}

export const mindMapSet = defineFixHandler({
  apply,
  audience: "everyone",
  model: MODEL,
  named: ({ id }) => id,
  op: "set",
  proposal: {
    company: {
      example: null,
      rules:
        "set: { structure } rewrites the words of a chapter's map, as get_chapter_map shows it. Keep its branches, points, columns and drawing descriptions. Its picture goes, since it says the old words, and people read the map as an outline.",
    },
    fields: ["structure"],
    rules:
      "Non-running maps of public chapters only. Keep branches, points, comparison columns and drawing descriptions. The outline changes and a durable workflow redraws the picture; old readers keep their copy. A revert puts the old outline's picture back with no redraw.",
    schema: z.strictObject({ id: idSchema, model: z.literal(MODEL), set: setFieldsSchema }),
  },
  resolve,
  revert: (db, stored, _context, scope) =>
    resolve(db, { ...toRevertedSet(stored), restoredPicture: stored.picture.before }, scope),
  stored: z.object({
    fields: z.array(fieldChangeSchema).min(1),
    id: idSchema,
    model: z.literal(MODEL),
    op: z.literal("set"),
    picture: pictureChangeSchema,
  }),
  table: "chapter_mind_maps",
  targets: (stored) => [...fieldTargets(stored), { id: stored.id, model: MODEL, part: "picture" }],
  toProposed: (stored) => ({
    ...toSetProposal(stored),
    restoredPicture: stored.picture.after ?? undefined,
  }),
});
