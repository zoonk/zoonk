import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, found, listOf, sql } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { parseCourseLandingPageContent } from "../../courses/course-landing-page";
import { readSavedLessonMap } from "../../library/lessons/lesson-map";
import { retitleLessonPlanItems } from "../../plans/_utils/retitle-lesson-plan-items";
import { type FixScope, isPrivateTo } from "../_utils/fix-scope";
import {
  type Json,
  PRIVATE_CONTENT,
  type Resolution,
  changedFields,
  nonEmptyText,
  refuse,
  toJson,
} from "../_utils/resolved-change";
import { type ContentFixEffect } from "../contract";
import {
  type FieldChange,
  type PlanRoots,
  defineFixHandler,
  fieldChangeSchema,
  fieldTargets,
  idSchema,
  setFieldsSchema,
  toRevertedSet,
  toSetProposal,
} from "./fix-handler";
import { clearedDescription, extraData } from "./text-row-fields";

type TextModel = "Chapter" | "Course" | "Lesson";

const UNIT_KINDS = { Chapter: "chapter", Course: "course", Lesson: "lesson" } as const;

const TABLES = {
  Chapter: sql`library_chapters`,
  Course: sql`courses`,
  Lesson: sql`library_lessons`,
} as const;

const FIELDS = {
  Chapter: ["title", "description", "objectives"],
  Course: ["title", "description", "landingPage"],
  Lesson: ["title", "description", "summary", "canDo", "relatedQuestions"],
} as const satisfies Record<TextModel, readonly string[]>;

const RULES = {
  Chapter: "Public chapters only. Its address keeps its slug.",
  Course: "Public courses only. Its address keeps its slug.",
  Lesson:
    "A public lesson that isn't being written, with no new version waiting. Until it's written, only title, description and canDo, which its writer reads. summary keeps its shape and its ideas in order; each idea may change only its label and text.",
} as const satisfies Record<TextModel, string>;

function summaryProblem({ after, before }: { after: unknown; before: unknown }): string | null {
  const current = readSavedLessonMap(before);
  const next = readSavedLessonMap(after);

  if (!current) {
    return "This lesson has no map to fix.";
  }

  if (!next) {
    return "summary must be a lesson map: { shape?, ideas: [{ text, label?, about?, iconId? }] }.";
  }

  if (next.ideas.length !== current.ideas.length || next.shape !== current.shape) {
    return `summary must keep its shape and its ${String(current.ideas.length)} ideas in order, since screens point at ideas by position.`;
  }

  const moved = current.ideas.findIndex((idea, index) => {
    const { label, text: _text, ...kept } = idea;
    const { label: nextLabel, text: _nextText, ...nextKept } = next.ideas[index] ?? idea;

    return (
      (label === undefined) !== (nextLabel === undefined) || !isDeepStrictEqual(kept, nextKept)
    );
  });

  return moved === -1
    ? null
    : `summary.ideas.${String(moved)} may change only its label and text; its icon, its "about" line and the rest stay.`;
}

/** A course may have no description, so reverting one added to it writes null again. */
function isClearable({ field, model }: { field: string; model: TextModel }): boolean {
  return model === "Course" && field === "description";
}

function fieldProblem({
  after,
  before,
  field,
  model,
}: {
  after: unknown;
  before: unknown;
  field: string;
  model: TextModel;
}): string | null {
  if (field === "landingPage") {
    const current = parseCourseLandingPageContent(before);
    const next = parseCourseLandingPageContent(after);

    return current &&
      next &&
      current.audience.length === next.audience.length &&
      current.outcomes.length === next.outcomes.length
      ? null
      : "landingPage must keep its existing shape and list lengths.";
  }

  if (field === "objectives" || field === "relatedQuestions") {
    const parsed = z.array(z.string().trim().min(1)).safeParse(after);

    return parsed.success && Array.isArray(before) && parsed.data.length === before.length
      ? null
      : `${field} must keep its count and contain nonblank text.`;
  }

  if (field === "canDo" && after === null) {
    return null;
  }

  if (field === "summary") {
    return summaryProblem({ after, before });
  }

  if (after === null && isClearable({ field, model })) {
    return null;
  }

  return nonEmptyText(after) === null ? `${field} must be text that isn't blank.` : null;
}

function toValue({ after, field }: { after: Json; field: string }): Json {
  return ["summary", "landingPage", "objectives", "relatedQuestions"].includes(field) ||
    after === null
    ? after
    : nonEmptyText(after);
}

async function loadTextRow(db: TransactionClient, { id, model }: { id: string; model: TextModel }) {
  if (model === "Course") {
    const course = await db.orm.public.Course.where({ id })
      .select("description", "landingPage", "title", "userId", "visibility")
      .first();

    return (
      course && { owned: { ownerId: course.userId, visibility: course.visibility }, row: course }
    );
  }

  if (model === "Chapter") {
    const chapter = await db.orm.public.Chapter.where({ id })
      .select("description", "objectives", "ownerId", "title", "visibility")
      .first();

    return (
      chapter && { owned: chapter, row: { ...chapter, objectives: listOf(chapter.objectives) } }
    );
  }

  const lesson = await db.orm.public.Lesson.where({ id })
    .select("canDo", "description", "ownerId", "relatedQuestions", "summary", "title", "visibility")
    .first();

  return (
    lesson && {
      owned: lesson,
      row: { ...lesson, relatedQuestions: listOf(lesson.relatedQuestions) },
    }
  );
}

function toEffects({
  fields,
  id,
  model,
}: {
  fields: readonly { field: string }[];
  id: string;
  model: TextModel;
}): ContentFixEffect[] {
  return [
    fields.some((change) => change.field === "title") && { id, kind: "slugKept" as const, model },
    fields.some((change) => change.field === "summary") && {
      kind: "marksKept" as const,
      lessonId: id,
    },
  ].filter((effect) => effect !== false);
}

type TextStored<Model extends TextModel> = {
  fields: FieldChange[];
  id: string;
  model: Model;
  op: "set";
};

async function resolveTextRow<Model extends TextModel>(
  db: TransactionClient,
  { id, model, set }: { id: string; model: Model; set: Record<string, Json> },
  scope: FixScope,
): Promise<Resolution<TextStored<Model>>> {
  const fixable: readonly string[] = FIELDS[model];
  const unknownField = Object.keys(set).find((field) => !fixable.includes(field));

  if (unknownField) {
    return refuse(
      `${model}.${unknownField} isn't fixable. A ${model} fix may set ${fixable.join(", ")}.`,
    );
  }

  const loaded = await loadTextRow(db, { id, model });

  if (!loaded) {
    return refuse(`No ${model} with id ${id}.`);
  }

  if (isPrivateTo(scope, loaded.owned)) {
    return refuse(PRIVATE_CONTENT);
  }

  const row = z.record(z.string(), z.json()).parse(toJson(loaded.row));

  const problem = Object.entries(set)
    .map(([field, after]) => fieldProblem({ after, before: row[field], field, model }))
    .find((refusal) => refusal !== null);

  if (problem) {
    return refuse(problem);
  }

  const fields = changedFields(
    row,
    Object.entries(set).map(([field, after]) => [field, toValue({ after, field })] as const),
  );

  if (fields.length === 0) {
    return refuse(`${model} ${id} already has these values.`);
  }

  return {
    effects: toEffects({ fields, id, model }),
    ok: true,
    stored: { fields, id, model, op: "set" },
    unit: { id, kind: UNIT_KINDS[model] },
  };
}

function textData(fields: readonly { after: unknown; field: string }[]) {
  const { description, summary, title } = Object.fromEntries(
    fields.map(({ after, field }) => [field, after] as const),
  );

  return {
    ...(typeof title === "string" ? { normalizedTitle: normalizeString(title), title } : {}),
    ...(typeof description === "string" ? { description } : {}),
    ...(isJsonObject(summary) ? { summary } : {}),
  };
}

async function applyText(
  tx: TransactionClient,
  { fields, id, model }: { fields: readonly FieldChange[]; id: string; model: TextModel },
): Promise<void> {
  const where = { id };

  if (model === "Course") {
    await found(
      tx.orm.public.Course.where(where).updateAll({
        ...textData(fields),
        ...clearedDescription(fields),
        ...extraData(fields),
      }),
    );

    return;
  }

  if (model === "Chapter") {
    await found(
      tx.orm.public.Chapter.where(where).updateAll({ ...textData(fields), ...extraData(fields) }),
    );

    return;
  }

  const data = textData(fields);
  await found(tx.orm.public.Lesson.where(where).updateAll({ ...data, ...extraData(fields) }));

  if (data.title) {
    await retitleLessonPlanItems(tx, { lessonId: id, title: data.title });
  }
}

/** Plans read a chapter's or lesson's title, never its description or summary. */
function textPlanRoots({
  fields,
  id,
  model,
}: {
  fields: readonly FieldChange[];
  id: string;
  model: TextModel;
}): PlanRoots {
  const ids = fields.some(({ field }) => field === "title") ? [id] : [];

  if (model === "Chapter") {
    return { chapterIds: ids };
  }

  return model === "Lesson" ? { lessonIds: ids } : {};
}

function textRowHandler<Model extends TextModel>(model: Model, example?: Json) {
  return defineFixHandler({
    apply: (tx, stored) => applyText(tx, stored),
    audience: "everyone",
    model,
    named: ({ id }) => id,
    op: "set",
    planRoots: (stored) => textPlanRoots(stored),
    proposal: {
      example,
      fields: FIELDS[model],
      rules: RULES[model],
      schema: z.strictObject({ id: idSchema, model: z.literal(model), set: setFieldsSchema }),
    },
    resolve: resolveTextRow,
    revert: (db, stored, _context, scope) => resolveTextRow(db, toRevertedSet(stored), scope),
    stored: z.object({
      fields: z.array(fieldChangeSchema).min(1),
      id: idSchema,
      model: z.literal(model),
      op: z.literal("set"),
    }),
    table: TABLES[model],
    targets: (stored) => fieldTargets(stored),
    toProposed: (stored) => toSetProposal(stored),
  });
}

export const courseSet = textRowHandler("Course");
export const chapterSet = textRowHandler("Chapter");
export const lessonSet = textRowHandler("Lesson", {
  id: "00000000-0000-4000-8000-000000000001",
  model: "Lesson",
  set: { title: "Adding fractions" },
});
