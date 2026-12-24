import { type TransactionClient, found, prisma, related, sql } from "@zoonk/db";
import { LessonScreenSuggestion } from "@zoonk/db/enums";
import { databaseSchema } from "@zoonk/db/schema";
import { z } from "zod";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { type FixScope, isPrivateTo } from "../_utils/fix-scope";
import {
  type FixUnit,
  NOT_CURRENT_SCREEN,
  PRIVATE_CONTENT,
  type Resolution,
  refuse,
} from "../_utils/resolved-change";
import { questionPartProblem, questionReaders } from "./bank-item";
import { defineFixHandler, fieldChangeSchema, idSchema } from "./fix-handler";
import { RUNNING_MAP } from "./mind-map";

const rowSchema = z.record(z.string(), z.json());

type Row = z.infer<typeof rowSchema>;
type RemovalOp = "putBack" | "remove";

type Loaded = {
  problem?: string;
  /** Every column, so putting it back makes the same row. */
  row: Row;
  unit: FixUnit;
};

/** Dates become text, as the change stores them. */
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

/** The deleted row to write again, with the dates `toRow` made text. */
function toSavedRow(model: string, row: Row): Record<string, unknown> {
  const fields = databaseSchema.models.find(({ name }) => name === model)?.fields ?? [];
  const dates = new Set(fields.flatMap(({ name, type }) => (type === "DateTime" ? [name] : [])));

  return Object.fromEntries(
    Object.entries(row).map(([column, value]) => [
      column,
      typeof value === "string" && dates.has(column) ? new Date(value) : value,
    ]),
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
  drop: (tx: TransactionClient, id: string) => Promise<unknown>;
  /** Who wrote what's at the place it had, for something a place holds one of. */
  findWriter?: (db: TransactionClient, row: Row) => Promise<string | null>;
  load: (db: TransactionClient, id: string, scope: FixScope) => Promise<Loaded | null>;
  model: Model;
  putBack: (tx: TransactionClient, row: Record<string, unknown>) => Promise<unknown>;
  rules: string;
  /** The column people read. */
  shows: string;
}) {
  const table = {
    AnswerExplanation: sql`answer_explanations`,
    ChapterMindMap: sql`chapter_mind_maps`,
    TutorFigure: sql`tutor_figures`,
    TutorSharedAnswer: sql`tutor_shared_answers`,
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

    if ((await spec.findWriter?.(db, row)) === COMPANY_WRITER) {
      return refuse(`Someone wrote another ${spec.model} there since.`);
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
        await spec.putBack(tx, toSavedRow(spec.model, row));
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
        await spec.drop(tx, id);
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

export const onScreen = prisma.orm.public.Step.fragment((step) =>
  step
    .select("lessonId", "retiredAt", "staged")
    .include("lesson", (lesson) => lesson.select("ownerId", "visibility")),
);

type OnScreen = {
  lesson: { ownerId: string | null; visibility: string } | null;
  retiredAt: Date | null;
  staged: boolean;
};

export function screenPartProblem(step: OnScreen, scope: FixScope): string | undefined {
  if (isPrivateTo(scope, related(step.lesson))) {
    return PRIVATE_CONTENT;
  }

  return step.retiredAt || step.staged ? NOT_CURRENT_SCREEN : undefined;
}

/** The place a buddy's answer has, and the one an explanation has, as their rows name it. */
const suggestionPlace = z.object({ stepId: idSchema, suggestion: z.enum(LessonScreenSuggestion) });

const answerPlace = z.object({
  itemId: idSchema.nullable(),
  language: z.string(),
  normalizedAnswer: z.string(),
  stepId: idSchema.nullable(),
});

export const buddyAnswerRemoval = removalHandlers({
  drop: (tx, id) => found(tx.orm.public.TutorSharedAnswer.where({ id }).deleteAll()),
  findWriter: async (db, row) => {
    const there = await db.orm.public.TutorSharedAnswer.where(suggestionPlace.parse(row)).first();
    return there?.model ?? null;
  },
  load: async (db, id, scope) => {
    const saved = await db.orm.public.TutorSharedAnswer.where({ id })
      .include("step", (step) => step.with(onScreen))
      .first();

    if (!saved) {
      return null;
    }

    const { step: shownOn, ...row } = saved;
    const step = related(shownOn);

    return {
      problem: screenPartProblem(step, scope),
      row: toRow(row),
      unit: { id: step.lessonId, kind: "lesson" },
    };
  },
  model: "TutorSharedAnswer",
  putBack: async (tx, row) => {
    // Ours, written since for whoever asked next.
    await tx.orm.public.TutorSharedAnswer.where(suggestionPlace.parse(row)).deleteAndCount();

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The row is the one this change deleted.
    return tx.orm.public.TutorSharedAnswer.create(row as never);
  },
  rules:
    "The next person who taps that suggestion gets a new answer from Zoonk's AI, on the company's bill.",
  shows: "answer",
});

export const explanationRemoval = removalHandlers({
  drop: (tx, id) => found(tx.orm.public.AnswerExplanation.where({ id }).deleteAll()),
  findWriter: async (db, row) => {
    const there = await db.orm.public.AnswerExplanation.where(answerPlace.parse(row)).first();
    return there?.model ?? null;
  },
  load: async (db, id, scope) => {
    const saved = await db.orm.public.AnswerExplanation.where({ id })
      .include("item", (item) => item.with(questionReaders))
      .include("step", (step) => step.with(onScreen))
      .first();

    if (!saved) {
      return null;
    }

    const { item, step, ...row } = saved;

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
    await tx.orm.public.AnswerExplanation.where(answerPlace.parse(row)).deleteAndCount();

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The row is the one this change deleted.
    return tx.orm.public.AnswerExplanation.create(row as never);
  },
  rules:
    "The next person who gives that answer and asks why gets a new one from Zoonk's AI, on the company's bill.",
  shows: "explanation",
});

export const drawingRemoval = removalHandlers({
  drop: (tx, id) => found(tx.orm.public.TutorFigure.where({ id }).deleteAll()),
  load: async (db, id, scope) => {
    const saved = await db.orm.public.TutorFigure.where({ id })
      .include("step", (step) => step.with(onScreen))
      .first();

    if (!saved) {
      return null;
    }

    const { step: shownOn, ...row } = saved;
    const step = related(shownOn);

    return {
      problem: screenPartProblem(step, scope),
      row: toRow(row),
      unit: { id: step.lessonId, kind: "lesson" },
    };
  },
  model: "TutorFigure",
  putBack: (tx, row) =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The row is the one this change deleted.
    tx.orm.public.TutorFigure.create(row as never),
  rules: "A drawing the buddy made for a screen because someone asked for one.",
  shows: "content",
});

export const chapterMapRemoval = removalHandlers({
  drop: (tx, id) => found(tx.orm.public.ChapterMindMap.where({ id }).deleteAll()),
  load: async (db, id, scope) => {
    const saved = await db.orm.public.ChapterMindMap.where({ id })
      .include("chapter", (chapterRow) => chapterRow.select("ownerId", "visibility"))
      .first();

    if (!saved) {
      return null;
    }

    const { chapter, ...row } = saved;

    return {
      problem:
        (isPrivateTo(scope, related(chapter)) ? PRIVATE_CONTENT : undefined) ??
        (row.status === "running" ? RUNNING_MAP : undefined),
      row: toRow(row),
      unit: { id: row.chapterId, kind: "chapter" },
    };
  },
  model: "ChapterMindMap",
  putBack: (tx, row) =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The row is the one this change deleted.
    tx.orm.public.ChapterMindMap.create(row as never),
  rules: "A chapter's map. Anyone who asks for it again gets a new one from Zoonk's AI.",
  shows: "structure",
});
