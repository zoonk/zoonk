import { isDeepStrictEqual } from "node:util";
import { normalizeIconName } from "@zoonk/ai/tasks/icons/icon-need";
import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { oweLessonsShowing } from "../_utils/lessons-showing";
import { type Resolution, refuse } from "../_utils/resolved-change";
import { type IconDrawing, iconDrawingSchema, iconMediaKey } from "../media-schema";
import { type FixContext, defineFixHandler, idSchema } from "./fix-handler";
import { sharedRowHandler } from "./shared-row";

const MODEL = "LessonIcon";
const TABLE = "lesson_icons";
const MAX_TAGS = 5;

const words = z
  .string()
  .refine((value) => normalizeIconName(value) === value, {
    error: "Lowercase English words, four at most",
  });

const iconFields = { tags: z.array(words).max(MAX_TAGS) };

async function loadIcon(db: TransactionClient, id: string) {
  const row = await db.query.lessonIcons.findFirst({ where: { id } });

  if (!row) {
    return { problem: `No ${MODEL} with id ${id}.` };
  }

  const drawing = iconDrawingSchema.safeParse({
    ...row,
    generatedAt: row.generatedAt?.toISOString(),
  });

  return row.status === "completed" && drawing.success
    ? { drawing: drawing.data, name: row.name, tags: row.tags }
    : { problem: "This icon isn't drawn yet." };
}

export const lessonIconSet = sharedRowHandler({
  fields: iconFields,
  load: async (db, id) => {
    const icon = await loadIcon(db, id);

    return {
      problem: icon.problem,
      row: { tags: icon.tags ?? [] },
      unit: { id, kind: "lessonIcon" },
    };
  },
  model: MODEL,
  rules:
    "An icon every lesson shares: tags are up to 5 other words for what its picture shows, which say which thing its name means. Set them when the picture is right and they say something else, such as a photo camera whose words say camcorder. Its name never changes, since lessons look it up by name.",
  table: TABLE,
  write: (tx, id, values) =>
    tx
      .update(tables.lessonIcons)
      .set(z.object(iconFields).partial().parse(values))
      .where(eq(tables.lessonIcons.id, id))
      .returning()
      .then(foundRow),
});

type Redraw = { before: IconDrawing; id: string; model: typeof MODEL; op: "redraw" };

type Restored = Omit<Redraw, "op"> & { after: IconDrawing; op: "restoreDrawing" };

async function writeDrawing(
  tx: TransactionClient,
  { context, drawing, id }: { context: FixContext; drawing: IconDrawing; id: string },
): Promise<void> {
  const { generatedAt, model, promptVersion, smallUrl, styleVersion, url } = drawing;

  foundRow(
    await tx
      .update(tables.lessonIcons)
      .set({
        generatedAt: new Date(generatedAt),
        model,
        promptVersion,
        smallUrl,
        styleVersion,
        url,
      })
      .where(eq(tables.lessonIcons.id, id))
      .returning({ id: tables.lessonIcons.id }),
  );

  await oweLessonsShowing(tx, { context, unit: { id, kind: "lessonIcon" } });
}

async function resolveRedraw(
  db: TransactionClient,
  { id }: { id: string },
): Promise<Resolution<Redraw>> {
  const icon = await loadIcon(db, id);

  if (icon.problem !== undefined) {
    return refuse(icon.problem);
  }

  const { drawing, name, tags } = icon;

  return {
    effects: [],
    media: [{ key: iconMediaKey(id), kind: "icon", need: { name, searchWords: tags } }],
    ok: true,
    stored: { before: drawing, id, model: MODEL, op: "redraw" },
    unit: { id, kind: "lessonIcon" },
  };
}

async function resolveRestore(
  db: TransactionClient,
  { drawing, id }: { drawing: IconDrawing; id: string },
): Promise<Resolution<Restored>> {
  const icon = await loadIcon(db, id);

  if (icon.problem !== undefined) {
    return refuse(icon.problem);
  }

  if (isDeepStrictEqual(icon.drawing, drawing)) {
    return refuse("This icon already has this drawing.");
  }

  return {
    effects: [],
    ok: true,
    stored: { after: drawing, before: icon.drawing, id, model: MODEL, op: "restoreDrawing" },
    unit: { id, kind: "lessonIcon" },
  };
}

/** A drawing is made from the tags too, so no other change of its fix or batch sets them. */
function drawingTargets({ id }: { id: string }) {
  return ["drawing", ...Object.keys(iconFields)].map((part) => ({ id, model: MODEL, part }));
}

export const lessonIconRedraw = defineFixHandler({
  apply: async (tx, stored, context) => {
    const drawn = context.media.get(iconMediaKey(stored.id));

    if (drawn?.kind !== "icon") {
      throw new Error(`Content fix ${context.fixId} has no new drawing for its icon`);
    }

    await writeDrawing(tx, { context, drawing: drawn, id: stored.id });
  },
  model: MODEL,
  op: "redraw",
  proposal: {
    rules:
      "{ redraw: true } draws an icon again from its name and tags, when its picture shows something else. It's drawn before it can be approved, and the approver sees both. Lessons that show it get the new one. A revert puts the old one back. Tags that mislead the drawing are set and approved first, in a fix of their own.",
    schema: z.strictObject({ id: idSchema, model: z.literal(MODEL), redraw: z.literal(true) }),
  },
  resolve: (db, proposed) => resolveRedraw(db, proposed),
  revert: (db, stored) => resolveRestore(db, { drawing: stored.before, id: stored.id }),
  stored: z.object({
    before: iconDrawingSchema,
    id: idSchema,
    model: z.literal(MODEL),
    op: z.literal("redraw"),
  }),
  table: TABLE,
  targets: drawingTargets,
  toProposed: ({ id, model }) => ({ id, model, redraw: true as const }),
});

/** Only a revert builds this: it puts back the drawing a redraw replaced. */
export const lessonIconRestoreDrawing = defineFixHandler({
  apply: (tx, stored, context) =>
    writeDrawing(tx, { context, drawing: stored.after, id: stored.id }),
  model: MODEL,
  op: "restoreDrawing",
  resolve: (db, proposed: { drawing: IconDrawing; id: string }) => resolveRestore(db, proposed),
  revert: (db, stored) => resolveRestore(db, { drawing: stored.before, id: stored.id }),
  stored: z.object({
    after: iconDrawingSchema,
    before: iconDrawingSchema,
    id: idSchema,
    model: z.literal(MODEL),
    op: z.literal("restoreDrawing"),
  }),
  table: TABLE,
  targets: drawingTargets,
  toProposed: ({ after, id }) => ({ drawing: after, id }),
});
