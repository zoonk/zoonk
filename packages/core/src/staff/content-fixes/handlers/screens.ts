import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, sql } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { loadLessonDataTables } from "../../../library/data-tables/load-data-tables";
import { owedClipsData } from "../../../library/lessons/screen-clips";
import { type DataTables } from "../../../library/quality/_utils/table-cells";
import { normalizeStepContentValue } from "../../../library/steps/contract/normalize-step-content";
import { isRelationKind } from "../../../library/steps/contract/step-contract";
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

type ScreenModel = "Step" | "StepVariant";

type ContentStored<Model extends ScreenModel> = {
  fields: FieldChange[];
  id: string;
  model: Model;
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

function onlyContent(set: Record<string, Json>, model: ScreenModel) {
  const fields = Object.keys(set);

  return fields.length === 1 && fields[0] === "content"
    ? null
    : `A ${model} fix sets only content, the whole screen as JSON.`;
}

function resolveContent<Model extends ScreenModel>({
  after: sent,
  before,
  id,
  model,
  step,
  tables,
}: {
  after: Json;
  before: Json;
  id: string;
  model: Model;
  step: ScreenRow;
  tables: DataTables;
}): Resolution<ContentStored<Model>> {
  const { content: after, problem } = prepareScreenContent({
    before,
    content: toJson(normalizeStepContentValue(sent)),
    kind: step.kind,
    language: step.lesson.targetLanguage,
    tables,
  });

  if (problem) {
    return refuse(problem);
  }

  const copied = copiedFieldProblem({ after, before, step });

  if (copied) {
    return refuse(copied);
  }

  const keyedElsewhere = model === "Step" && step.item?.format === "numeric";
  const verdict = checkScreenContentChange({ after, before, keyedElsewhere, kind: step.kind });

  if (!verdict.ok) {
    return refuse(`content: ${verdict.problem}`);
  }

  if (isDeepStrictEqual(after, before)) {
    return refuse(`${model} ${id} already has this content.`);
  }

  const effects: ContentFixEffect[] = [
    !keyedElsewhere && verdict.changesAnswerKey && { id, kind: "answerKeyChanged" as const, model },
    !keyedElsewhere && verdict.changesQuestion && { id, kind: "questionChanged" as const, model },
    { kind: "marksKept" as const, lessonId: step.lessonId },
  ].filter((effect) => effect !== false);

  return {
    effects,
    ok: true,
    stored: {
      ...bankedCheckRef(model, step),
      fields: [{ after, before, field: "content" }],
      id,
      model,
      op: "set",
    },
    unit: { id: step.lessonId, kind: "lesson" },
  };
}

/** What a screen fix deletes: answers explained and tutor answers shared, written from the old screen. */
export async function writtenFromScreen(db: TransactionClient, stepId: string) {
  const [explanations, tutorAnswers] = await Promise.all([
    db.answerExplanation.count({ where: { stepId } }),
    db.tutorSharedAnswer.count({ where: { stepId } }),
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
  await tx.answerExplanation.deleteMany({ where: { stepId: { in: [...stepIds] } } });
  await tx.tutorSharedAnswer.deleteMany({ where: { stepId: { in: [...stepIds] } } });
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
): Promise<Resolution<ContentStored<"Step">>> {
  const fieldIssue = onlyContent(set, "Step");

  if (fieldIssue) {
    return refuse(fieldIssue);
  }

  const step = await db.step.findUnique({
    select: { ...screenSelect, content: true },
    where: { id },
  });

  if (!step) {
    return refuse(`No Step with id ${id}.`);
  }

  const problem = screenProblem(step);

  if (problem) {
    return refuse(problem);
  }

  const before = toJson(step.content);
  const tables = await loadLessonDataTables(step.lessonId, db);

  const resolved = resolveContent({
    after: set.content ?? null,
    before,
    id,
    model: "Step",
    step,
    tables,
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

async function resolveVariantContent(
  db: TransactionClient,
  { id, set }: { id: string; set: Record<string, Json> },
): Promise<Resolution<ContentStored<"StepVariant">>> {
  const fieldIssue = onlyContent(set, "StepVariant");

  if (fieldIssue) {
    return refuse(fieldIssue);
  }

  const variant = await db.stepVariant.findUnique({
    select: { content: true, step: { select: screenSelect }, stepId: true },
    where: { id },
  });

  if (!variant) {
    return refuse(`No StepVariant with id ${id}.`);
  }

  const problem = screenProblem(variant.step);

  if (problem) {
    return refuse(problem);
  }

  const resolved = resolveContent({
    after: set.content ?? null,
    before: toJson(variant.content),
    id,
    model: "StepVariant",
    step: variant.step,
    tables: await loadLessonDataTables(variant.step.lessonId, db),
  });

  return withWrittenFromScreen(db, { resolved, stepId: variant.stepId });
}

function contentOf(fields: readonly FieldChange[]) {
  const content = fields.find((field) => field.field === "content")?.after;

  if (!isJsonObject(content)) {
    throw new Error("A screen fix holds no content object");
  }

  return content;
}

const contentStored = <Model extends ScreenModel>(model: Model) =>
  z.object({
    checkItemId: idSchema.optional(),
    fields: z.array(fieldChangeSchema).min(1),
    id: idSchema,
    model: z.literal(model),
    op: z.literal("set"),
  });

const SCREEN_RULES =
  "A current screen of a published lesson, of any kind; send the whole content. It keeps its fields, ids, option count and order (setOptions changes options), references and picture requests, and changes what learners read before answering or which answer is right, never both, except a language exercise's words (fillBlank, multipleChoice, matchColumns…), which may change together. A screen with a numeric practice question changes in the same fix as that Item, as the question draws it. A spoken screen's sentence fields and a word or sentence screen change with their Word or Sentence. Its variants (StepVariant) can be set in the same fix; the ones left out keep their content. An explanation or worked example whose text changes gets the example box and underline it lacks marked at proposal. Its saved answer explanations and shared tutor answers are deleted. A learner who started the lesson before the fix is never marked wrong for it.";

export const stepSet = defineFixHandler({
  apply: async (tx, stored, context) => {
    const content = contentOf(stored.fields);
    const marks = await remarkedStep(tx, { content, id: stored.id, media: context.media });
    await redrawScreenReads(tx, { changed: { content, id: stored.id }, stepId: stored.id });

    const step = await tx.step.update({
      data: { content, ...owedClipsData(content), ...(marks && { marks }) },
      where: { id: stored.id },
    });

    await syncStepCheckQuestion(tx, step);
    await deleteWrittenFromScreens(tx, [stored.id]);
  },
  model: "Step",
  op: "set",
  planRoots: ({ checkItemId }) => ({ itemIds: checkItemId ? [checkItemId] : [] }),
  proposal: {
    fields: ["content"],
    rules: SCREEN_RULES,
    schema: z.strictObject({ id: idSchema, model: z.literal("Step"), set: setFieldsSchema }),
  },
  resolve: (db, proposed) => resolveStepContent(db, proposed),
  revert: (db, stored) => resolveStepContent(db, toRevertedSet(stored)),
  stored: contentStored("Step"),
  table: sql`library_steps`,
  targets: (stored) => fieldTargets(stored),
  toProposed: (stored) => toSetProposal(stored),
});

export const variantSet = defineFixHandler({
  apply: async (tx, stored) => {
    const content = contentOf(stored.fields);

    const { stepId } = await tx.stepVariant.findUniqueOrThrow({
      select: { stepId: true },
      where: { id: stored.id },
    });

    await redrawScreenReads(tx, { changed: { content, id: stored.id }, stepId });
    await tx.stepVariant.update({ data: { content }, where: { id: stored.id } });

    await deleteWrittenFromScreens(tx, [stepId]);
  },
  model: "StepVariant",
  op: "set",
  proposal: {
    fields: ["content"],
    rules: "Same rules as its screen's content.",
    schema: z.strictObject({ id: idSchema, model: z.literal("StepVariant"), set: setFieldsSchema }),
  },
  resolve: (db, proposed) => resolveVariantContent(db, proposed),
  revert: (db, stored) => resolveVariantContent(db, toRevertedSet(stored)),
  stored: contentStored("StepVariant"),
  table: sql`step_variants`,
  targets: (stored) => fieldTargets(stored),
  toProposed: (stored) => toSetProposal(stored),
});
