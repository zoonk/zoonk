import { isDeepStrictEqual } from "node:util";
import { type Filter, type TransactionClient, eq, foundRow, matching, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { loadLessonDataTables } from "../../library/data-tables/load-data-tables";
import { owedClipsData } from "../../library/lessons/screen-clips";
import { type DataTables } from "../../library/quality/_utils/table-cells";
import { normalizeStepContentValue } from "../../library/steps/contract/normalize-step-content";
import { isRelationKind } from "../../library/steps/contract/step-contract";
import {
  type Json,
  NOT_CURRENT_SCREEN,
  type Resolution,
  refuse,
  toJson,
} from "../_utils/resolved-change";
import { remarkedStep, stepMarksNeed } from "../_utils/screen-marks";
import { type ContentFixEffect } from "../contract";
import { checkScreenContentChange } from "../screen-content-rules";
import {
  type ScreenRow,
  bankedCheckRef,
  screenSelect,
  syncStepCheckQuestion,
} from "./check-question";
import {
  type FieldChange,
  defineFixHandler,
  fieldChangeSchema,
  fieldTargets,
  idSchema,
  setFieldsSchema,
  toRevertedSet,
  toSetProposal,
} from "./fix-handler";
import { prepareScreenContent } from "./screen-content";
import { redrawScreenReads } from "./screen-reads";

type ContentStored = {
  fields: FieldChange[];
  id: string;
  model: "Step";
  op: "set";
  checkItemId?: string;
};

/** A spoken screen copies its sentence; those fields change with the sentence, not the screen. */
const SENTENCE_FIELDS = ["romanization", "targetText", "translation"] as const;

function screenProblem(step: ScreenRow): string | null {
  if (step.retiredAt || step.staged) {
    return NOT_CURRENT_SCREEN;
  }

  if (isRelationKind(step.kind)) {
    const row = step.wordId ? `Word ${step.wordId}` : `Sentence ${step.sentenceId ?? ""}`;
    return `This screen shows ${row} and holds no text of its own; fix that row instead.`;
  }

  return null;
}

function copiedFieldProblem({
  after,
  before,
  step,
}: {
  after: Json;
  before: Json;
  step: ScreenRow;
}): string | null {
  if (!step.sentenceId || !isJsonObject(after) || !isJsonObject(before)) {
    return null;
  }

  const copied = SENTENCE_FIELDS.find((field) => !isDeepStrictEqual(after[field], before[field]));

  return copied
    ? `content.${copied} is copied from Sentence ${step.sentenceId}; fix the sentence instead.`
    : null;
}

function onlyContent(set: Record<string, Json>) {
  const fields = Object.keys(set);

  return fields.length === 1 && fields[0] === "content"
    ? null
    : `A Step fix sets only content, the whole screen as JSON.`;
}

function resolveContent({
  after: sent,
  before,
  id,
  step,
  tables: dataTables,
}: {
  after: Json;
  before: Json;
  id: string;
  step: ScreenRow;
  tables: DataTables;
}): Resolution<ContentStored> {
  const { content: after, problem } = prepareScreenContent({
    before,
    content: toJson(normalizeStepContentValue(sent)),
    kind: step.kind,
    language: step.lesson.targetLanguage,
    tables: dataTables,
  });

  if (problem) {
    return refuse(problem);
  }

  const copied = copiedFieldProblem({ after, before, step });

  if (copied) {
    return refuse(copied);
  }

  const keyedElsewhere = step.item?.format === "numeric";
  const verdict = checkScreenContentChange({ after, before, keyedElsewhere, kind: step.kind });

  if (!verdict.ok) {
    return refuse(`content: ${verdict.problem}`);
  }

  if (isDeepStrictEqual(after, before)) {
    return refuse(`Step ${id} already has this content.`);
  }

  const effects: ContentFixEffect[] = [
    !keyedElsewhere &&
      verdict.changesAnswerKey && { id, kind: "answerKeyChanged" as const, model: "Step" as const },
    !keyedElsewhere &&
      verdict.changesQuestion && { id, kind: "questionChanged" as const, model: "Step" as const },
    { kind: "marksKept" as const, lessonId: step.lessonId },
  ].filter((effect) => effect !== false);

  return {
    effects,
    ok: true,
    stored: {
      ...bankedCheckRef(step),
      fields: [{ after, before, field: "content" }],
      id,
      model: "Step",
      op: "set",
    },
    unit: { id: step.lessonId, kind: "lesson" },
  };
}

/** What a model wrote from a screen goes with its old words. What a company wrote is its own to change. */
const BY_MODEL = { model: { ne: COMPANY_WRITER } } satisfies Filter<"answerExplanations">;

/** What a screen fix deletes: answers explained and tutor answers shared, written from the old screen. */
export async function writtenFromScreen(db: TransactionClient, stepId: string) {
  const [explanations, tutorAnswers] = await Promise.all([
    db.$count(tables.answerExplanations, matching.answerExplanations({ ...BY_MODEL, stepId })),
    db.$count(tables.tutorSharedAnswers, matching.tutorSharedAnswers({ ...BY_MODEL, stepId })),
  ]);

  return [
    ...(explanations > 0
      ? [{ count: explanations, kind: "answerExplanationsDeleted" as const, stepId }]
      : []),
    ...(tutorAnswers > 0
      ? [{ count: tutorAnswers, kind: "tutorAnswersDeleted" as const, stepId }]
      : []),
  ];
}

export async function deleteWrittenFromScreens(
  tx: TransactionClient,
  stepIds: readonly string[],
): Promise<void> {
  const where = {
    ...BY_MODEL,
    stepId: { in: [...stepIds] },
  } satisfies Filter<"answerExplanations">;

  await tx.delete(tables.answerExplanations).where(matching.answerExplanations(where));

  await tx.delete(tables.tutorSharedAnswers).where(matching.tutorSharedAnswers(where));
}

async function withWrittenFromScreen<Stored>(
  db: TransactionClient,
  { resolved, stepId }: { resolved: Resolution<Stored>; stepId: string },
): Promise<Resolution<Stored>> {
  return resolved.ok
    ? { ...resolved, effects: [...resolved.effects, ...(await writtenFromScreen(db, stepId))] }
    : resolved;
}

async function resolveStepContent(
  db: TransactionClient,
  { id, set }: { id: string; set: Record<string, Json> },
): Promise<Resolution<ContentStored>> {
  const fieldIssue = onlyContent(set);

  if (fieldIssue) {
    return refuse(fieldIssue);
  }

  const step = await db.query.steps.findFirst({
    columns: { ...screenSelect.columns, content: true },
    where: { id },
    with: { ...screenSelect.with },
  });

  if (!step) {
    return refuse(`No Step with id ${id}.`);
  }

  const problem = screenProblem(step);

  if (problem) {
    return refuse(problem);
  }

  const before = toJson(step.content);
  const dataTables = await loadLessonDataTables(step.lessonId, db);

  const resolved = resolveContent({
    after: set.content ?? null,
    before,
    id,
    step,
    tables: dataTables,
  });

  return withWrittenFromScreen(db, {
    resolved: resolved.ok
      ? {
          ...resolved,
          media: await stepMarksNeed(db, { after: contentOf(resolved.stored.fields), before, id }),
        }
      : resolved,
    stepId: id,
  });
}

function contentOf(fields: readonly FieldChange[]) {
  const content = fields.find((field) => field.field === "content")?.after;

  if (!isJsonObject(content)) {
    throw new Error("A screen fix holds no content object");
  }

  return content;
}

const contentStored = z.object({
  checkItemId: idSchema.optional(),
  fields: z.array(fieldChangeSchema).min(1),
  id: idSchema,
  model: z.literal("Step"),
  op: z.literal("set"),
});

const SCREEN_RULES =
  "A current screen of a published lesson, of any kind; send the whole content. It keeps its fields, ids, option count and order (setOptions changes options), references and picture requests, and changes what learners read before answering or which answer is right, never both, except a language exercise's words (fillBlank, multipleChoice, matchColumns…), which may change together. A screen with a numeric practice question changes in the same fix as that Item, as the question draws it. A spoken screen's sentence fields and a word or sentence screen change with their Word or Sentence. An explanation or worked example whose text changes gets the example box and underline it lacks marked at proposal. Its saved answer explanations and shared tutor answers are deleted. A learner who started the lesson before the fix is never marked wrong for it.";

const COMPANY_SCREEN_RULES =
  "One screen's words; send its whole content, as get_lesson shows it. It keeps its kind, fields, ids, option count and order (setOptions changes options), and changes what people read before answering or which answer is right, never both. Its practice question changes with it. What our AI had answered about the old words is deleted; what the company wrote stays, so check it still fits. Someone who already started the lesson is never marked wrong for the change.";

export const stepSet = defineFixHandler({
  apply: async (tx, stored, context) => {
    const content = contentOf(stored.fields);
    const marks = await remarkedStep(tx, { content, id: stored.id, media: context.media });
    await redrawScreenReads(tx, { content, stepId: stored.id });

    const step = foundRow(
      await tx
        .update(tables.steps)
        .set({ content, ...owedClipsData(content), ...(marks && { marks }) })
        .where(eq(tables.steps.id, stored.id))
        .returning(),
    );

    await syncStepCheckQuestion(tx, step);
    await deleteWrittenFromScreens(tx, [stored.id]);
  },
  audience: "everyone",
  model: "Step",
  named: ({ id }) => id,
  op: "set",
  planRoots: ({ checkItemId }) => ({ itemIds: checkItemId ? [checkItemId] : [] }),
  proposal: {
    company: { rules: COMPANY_SCREEN_RULES },
    fields: ["content"],
    rules: SCREEN_RULES,
    schema: z.strictObject({ id: idSchema, model: z.literal("Step"), set: setFieldsSchema }),
  },
  resolve: (db, proposed) => resolveStepContent(db, proposed),
  revert: (db, stored) => resolveStepContent(db, toRevertedSet(stored)),
  stored: contentStored,
  table: "library_steps",
  targets: (stored) => fieldTargets(stored),
  toProposed: (stored) => toSetProposal(stored),
});
