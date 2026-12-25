import { type TransactionClient, eq, foundRow, matching, sameAs, tables } from "@zoonk/db";
import { LessonScreenSuggestion } from "@zoonk/db/enums";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { type FixScope, isPrivateTo } from "../_utils/fix-scope";
import { type FixUnit, PRIVATE_CONTENT, type Resolution, refuse } from "../_utils/resolved-change";
import { QUESTION_READERS, questionPartProblem } from "./bank-item";
import { defineFixHandler, fieldChangeSchema, idSchema } from "./fix-handler";
import { RUNNING_MAP } from "./mind-map";
import { ON_SCREEN, screenPartProblem } from "./screen-part";

const rowSchema = z.record(z.string(), z.json());

type Row = z.infer<typeof rowSchema>;
/** The states of a map or drawing that a run still has to finish. */
const BEING_MADE = new Set<string>(["drawing", "running"]);

type RemovalOp = "putBack" | "remove";

type Loaded = {
  problem?: string;
  /** Every column, so putting it back makes the same row. */
  row: Row;
  unit: FixUnit;
};

/** Dates become text, as the change stores them and the database takes them back. */
function toRow(row: object): Row {
  return rowSchema.parse(
    Object.fromEntries(
      Object.entries(row).map(([column, value]) => [
        column,
        value instanceof Date ? value.toISOString() : value,
      ]),
    ),
  );
}

function removalStored<Model extends string, Op extends RemovalOp>(model: Model, op: Op) {
  return z.object({
    fields: z.array(fieldChangeSchema),
    id: idSchema,
    model: z.literal(model),
    op: z.literal(op),
    row: rowSchema,
    unit: z.object({ id: idSchema, kind: z.enum(["chapter", "item", "lesson"]) }),
  });
}

/** Deletes something people read beside a company's lesson, and its undo. */
function removalHandlers<
  Model extends "AnswerExplanation" | "ChapterMindMap" | "TutorFigure" | "TutorSharedAnswer",
>(spec: {
  /** What's at the place it had now, since a place holds one. */
  findThere: (
    db: TransactionClient,
    row: Row,
  ) => Promise<{ model: string | null; status?: string } | undefined>;
  load: (db: TransactionClient, id: string, scope: FixScope) => Promise<Loaded | null>;
  model: Model;
  putBack: (tx: TransactionClient, row: Row) => Promise<unknown>;
  rules: string;
  /** The column people read. */
  shows: string;
}) {
  const { name: table, rows } = {
    AnswerExplanation: { name: "answer_explanations", rows: tables.answerExplanations },
    ChapterMindMap: { name: "chapter_mind_maps", rows: tables.chapterMindMaps },
    TutorFigure: { name: "tutor_figures", rows: tables.tutorFigures },
    TutorSharedAnswer: { name: "tutor_shared_answers", rows: tables.tutorSharedAnswers },
  }[spec.model];

  const removal = removalStored(spec.model, "remove");
  const comeback = removalStored(spec.model, "putBack");
  const targets = ({ id }: { id: string }) => [{ id, model: spec.model, part: "removed" }];

  async function remove(
    db: TransactionClient,
    id: string,
    scope: FixScope,
  ): Promise<Resolution<z.infer<typeof removal>>> {
    const loaded = await spec.load(db, id, scope);

    if (!loaded || loaded.problem) {
      return refuse(loaded?.problem ?? `No ${spec.model} with id ${id}.`);
    }

    const { row, unit } = loaded;

    return {
      effects: [],
      ok: true,
      stored: removal.parse({
        fields: [{ after: null, before: row[spec.shows] ?? null, field: spec.shows }],
        id,
        model: spec.model,
        op: "remove",
        row,
        unit,
      }),
      unit,
    };
  }

  async function putBack(
    db: TransactionClient,
    { id, row, unit }: Pick<z.infer<typeof removal>, "id" | "row" | "unit">,
    scope: FixScope,
  ): Promise<Resolution<z.infer<typeof comeback>>> {
    if (await spec.load(db, id, scope)) {
      return refuse(`This ${spec.model} is there again.`);
    }

    const there = await spec.findThere(db, row);

    if (there?.model === COMPANY_WRITER) {
      return refuse(`Someone wrote another ${spec.model} there since.`);
    }

    if (there?.status && BEING_MADE.has(there.status)) {
      return refuse(`A new ${spec.model} is being made there. Undo this once it's ready.`);
    }

    return {
      effects: [],
      ok: true,
      stored: comeback.parse({
        fields: [{ after: row[spec.shows] ?? null, before: null, field: spec.shows }],
        id,
        model: spec.model,
        op: "putBack",
        row,
        unit,
      }),
      unit,
    };
  }

  return {
    putBack: defineFixHandler({
      apply: async (tx, { row }) => {
        await spec.putBack(tx, row);
      },
      audience: "company",
      lockIds: () => [],
      model: spec.model,
      named: ({ unit }: { id: string; row: Row; unit: FixUnit }) => unit.id,
      op: "putBack",
      resolve: (db, proposed, scope) => {
        const { id, row, unit } = proposed;
        return putBack(db, { id, row, unit: comeback.shape.unit.parse(unit) }, scope);
      },
      revert: (db, { id }, _context, scope) => remove(db, id, scope),
      stored: comeback,
      table,
      targets,
      toProposed: ({ id, row, unit }) => ({ id, row, unit }),
    }),
    remove: defineFixHandler({
      apply: async (tx, { id }) => {
        foundRow(await tx.delete(rows).where(eq(rows.id, id)).returning({ id: rows.id }));
      },
      audience: "company",
      model: spec.model,
      op: "remove",
      proposal: {
        rules: `{ model: "${spec.model}", id, remove: true }. ${spec.rules}`,
        schema: z
          .strictObject({ id: idSchema, model: z.literal(spec.model), remove: z.literal(true) })
          .transform(({ id }) => ({ id: idSchema.parse(id) })),
      },
      resolve: (db, { id }, scope) => remove(db, id, scope),
      revert: (db, stored, _context, scope) => putBack(db, stored, scope),
      stored: removal,
      table,
      targets,
      toProposed: ({ id }) => ({ id }),
      undoes: ({ unit }) => unit.id,
    }),
    /** What undoes adding one. */
    undoCreate: remove,
  };
}

/** The place a buddy's answer has, and the one an explanation has, as their rows name it. */
const suggestionPlace = z.object({ stepId: idSchema, suggestion: z.enum(LessonScreenSuggestion) });

const drawingPlace = z.object({ form: z.string(), stepId: idSchema });
const mapPlace = z.object({ chapterId: idSchema });

const answerPlace = z.object({
  itemId: idSchema.nullable(),
  language: z.string(),
  normalizedAnswer: z.string(),
  stepId: idSchema.nullable(),
});

function toAnswerPlace(row: Row) {
  const { itemId, stepId, ...place } = answerPlace.parse(row);
  return { ...place, itemId: sameAs(itemId), stepId: sameAs(stepId) };
}

export const buddyAnswerRemoval = removalHandlers({
  findThere: (db, row) =>
    db.query.tutorSharedAnswers.findFirst({ where: suggestionPlace.parse(row) }),
  load: async (db, id, scope) => {
    const found = await db.query.tutorSharedAnswers.findFirst({
      where: { id },
      with: { step: ON_SCREEN },
    });

    if (!found) {
      return null;
    }

    const { step, ...row } = found;

    return {
      problem: screenPartProblem(step, scope),
      row: toRow(row),
      unit: { id: step.lessonId, kind: "lesson" },
    };
  },
  model: "TutorSharedAnswer",
  putBack: async (tx, row) => {
    // Ours, written since for whoever asked next.
    await tx
      .delete(tables.tutorSharedAnswers)
      .where(matching.tutorSharedAnswers(suggestionPlace.parse(row)));

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The row is the one this change deleted.
    await tx.insert(tables.tutorSharedAnswers).values(row as never);
  },
  rules:
    "The next person who taps that suggestion gets a new answer from Zoonk's AI, on the company's bill.",
  shows: "answer",
});

export const explanationRemoval = removalHandlers({
  findThere: (db, row) => db.query.answerExplanations.findFirst({ where: toAnswerPlace(row) }),
  load: async (db, id, scope) => {
    const found = await db.query.answerExplanations.findFirst({
      where: { id },
      with: { item: QUESTION_READERS, step: ON_SCREEN },
    });

    if (!found) {
      return null;
    }

    const { item, step, ...row } = found;

    return {
      problem:
        (step && screenPartProblem(step, scope)) ??
        (item && questionPartProblem(scope, item)) ??
        undefined,
      row: toRow(row),
      unit: step ? { id: step.lessonId, kind: "lesson" } : { id: row.itemId ?? "", kind: "item" },
    };
  },
  model: "AnswerExplanation",
  putBack: async (tx, row) => {
    await tx
      .delete(tables.answerExplanations)
      .where(matching.answerExplanations(toAnswerPlace(row)));

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The row is the one this change deleted.
    await tx.insert(tables.answerExplanations).values(row as never);
  },
  rules:
    "The next person who gives that answer and asks why gets a new one from Zoonk's AI, on the company's bill.",
  shows: "explanation",
});

export const drawingRemoval = removalHandlers({
  findThere: (db, row) => db.query.tutorFigures.findFirst({ where: drawingPlace.parse(row) }),
  load: async (db, id, scope) => {
    const found = await db.query.tutorFigures.findFirst({
      where: { id },
      with: { step: ON_SCREEN },
    });

    if (!found) {
      return null;
    }

    const { step, ...row } = found;

    return {
      problem: screenPartProblem(step, scope),
      row: toRow(row),
      unit: { id: step.lessonId, kind: "lesson" },
    };
  },
  model: "TutorFigure",
  putBack: async (tx, row) => {
    await tx
      .delete(tables.tutorFigures)
      .where(matching.tutorFigures({ ...drawingPlace.parse(row), status: { ne: "drawing" } }));

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The row is the one this change deleted.
    await tx.insert(tables.tutorFigures).values(row as never);
  },
  rules: "A drawing the buddy made for a screen because someone asked for one.",
  shows: "content",
});

export const chapterMapRemoval = removalHandlers({
  findThere: (db, row) => db.query.chapterMindMaps.findFirst({ where: mapPlace.parse(row) }),
  load: async (db, id, scope) => {
    const found = await db.query.chapterMindMaps.findFirst({
      where: { id },
      with: { chapter: { columns: { ownerId: true, visibility: true } } },
    });

    if (!found) {
      return null;
    }

    const { chapter, ...row } = found;

    return {
      problem:
        (isPrivateTo(scope, chapter) ? PRIVATE_CONTENT : undefined) ??
        (row.status === "running" ? RUNNING_MAP : undefined),
      row: toRow(row),
      unit: { id: row.chapterId, kind: "chapter" },
    };
  },
  model: "ChapterMindMap",
  putBack: async (tx, row) => {
    await tx
      .delete(tables.chapterMindMaps)
      .where(matching.chapterMindMaps({ ...mapPlace.parse(row), status: { ne: "running" } }));

    const values = { ...row, structure: isJsonObject(row.structure) ? row.structure : null };
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The row is the one this change deleted.
    await tx.insert(tables.chapterMindMaps).values(values as never);
  },
  rules: "A chapter's map. Anyone who asks for it again gets a new one from Zoonk's AI.",
  shows: "structure",
});
