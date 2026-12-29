import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { parseCourseLandingPageContent } from "../../courses/course-landing-page";
import { oweLessonCover } from "../../library/lessons/owed-covers";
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
import { COVER_FIELDS, COVER_RULES, coverIconProblem, owesCover } from "./lesson-cover-fields";
import {
  clearedDescription,
  extraData,
  isClearable,
  summaryProblem,
  textData,
} from "./text-row-fields";

type TextModel = "Chapter" | "Course" | "Lesson";

const UNIT_KINDS = { Chapter: "chapter", Course: "course", Lesson: "lesson" } as const;

const TABLES = {
  Chapter: "library_chapters",
  Course: "courses",
  Lesson: "library_lessons",
} as const;

const FIELDS = {
  Chapter: ["title", "description", "objectives"],
  Course: ["title", "description", "landingPage"],
  Lesson: ["title", "description", "summary", "canDo", "relatedQuestions", ...COVER_FIELDS],
} as const satisfies Record<TextModel, readonly string[]>;

const RULES = {
  Chapter: "Public chapters only. Its address keeps its slug.",
  Course:
    "Public courses only. Its address keeps its slug. One on a company's page changes its title and line with AcademyCourse instead.",
  Lesson: `A public lesson that isn't being written, with no new version waiting. Until it's written, only title, description and canDo, which its writer reads, and its cover. summary keeps its shape and its ideas in order; each idea may change only its label and text. ${COVER_RULES}`,
} as const satisfies Record<TextModel, string>;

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
    const course = await db.query.courses.findFirst({
      columns: {
        description: true,
        landingPage: true,
        title: true,
        userId: true,
        visibility: true,
      },
      where: { id },
      with: { academyCourse: { columns: { courseId: true } } },
    });

    return (
      course && {
        isOnPage: course.academyCourse !== null,
        owned: { ownerId: course.userId, visibility: course.visibility },
        row: course,
      }
    );
  }

  if (model === "Chapter") {
    const chapter = await db.query.chapters.findFirst({
      columns: {
        description: true,
        objectives: true,
        ownerId: true,
        title: true,
        visibility: true,
      },
      where: { id },
    });

    return chapter && { owned: chapter, row: chapter };
  }

  const lesson = await db.query.lessons.findFirst({
    columns: {
      canDo: true,
      coverLine: true,
      description: true,
      iconId: true,
      ownerId: true,
      relatedQuestions: true,
      setTitle: true,
      summary: true,
      title: true,
      visibility: true,
    },
    where: { id },
  });

  return lesson && { owned: lesson, row: lesson };
}

function toEffects({
  fields,
  id,
  model,
}: {
  fields: readonly FieldChange[];
  id: string;
  model: TextModel;
}): ContentFixEffect[] {
  return [
    fields.some(({ field }) => field === "title") && { id, kind: "slugKept" as const, model },
    fields.some(({ field }) => field === "summary") && { kind: "marksKept" as const, lessonId: id },
    model === "Lesson" && owesCover(fields) && { kind: "coverOwed" as const, lessonId: id },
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

  if ("isOnPage" in loaded && loaded.isOnPage && ("title" in set || "description" in set)) {
    return refuse(
      "This course is on the company's page. Set its title and line with AcademyCourse.",
    );
  }

  const row = z.record(z.string(), z.json()).parse(toJson(loaded.row));

  const problem =
    Object.entries(set)
      .map(([field, after]) => fieldProblem({ after, before: row[field], field, model }))
      .find((found) => found !== null) ?? (await coverIconProblem(db, set));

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

async function applyText(
  tx: TransactionClient,
  { fields, id, model }: { fields: readonly FieldChange[]; id: string; model: TextModel },
): Promise<void> {
  if (model === "Course") {
    foundRow(
      await tx
        .update(tables.courses)
        .set({ ...textData(fields), ...clearedDescription(fields), ...extraData(fields) })
        .where(eq(tables.courses.id, id))
        .returning({ id: tables.courses.id }),
    );

    return;
  }

  if (model === "Chapter") {
    foundRow(
      await tx
        .update(tables.chapters)
        .set({ ...textData(fields), ...extraData(fields) })
        .where(eq(tables.chapters.id, id))
        .returning({ id: tables.chapters.id }),
    );

    return;
  }

  if (owesCover(fields)) {
    await oweLessonCover(tx, id);
  }

  const data = textData(fields);

  foundRow(
    await tx
      .update(tables.lessons)
      .set({ ...data, ...extraData(fields) })
      .where(eq(tables.lessons.id, id))
      .returning({ id: tables.lessons.id }),
  );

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
