import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { getScreenReadingTexts, holdsQuote } from "../../../library/steps/question-bases";
import { type ContentFixEffect, type StoredChange, contentFixChangesSchema } from "../contract";
import { type FixTarget } from "../handlers/fix-handler";
import { numericScreenProblem } from "../handlers/numeric-screen";
import { findStoredHandler, prepareProposedChange } from "../handlers/registry";
import {
  type ContentFixMediaNeed,
  normalizeContentFixMediaNeed,
  readContentFixMedia,
} from "../media-schema";
import { changesLessonOutline, lessonProblem } from "./lesson-problem";
import { changesLearnerLesson } from "./lesson-version-effect";
import { type FixUnit, type Json, type Refusal, type Resolution, refuse } from "./resolved-change";
import { isVocabularyUnit, vocabularyEffects } from "./vocabulary-unit";

export type PreparedFix = {
  changes: StoredChange[];
  effects: ContentFixEffect[];
  media: ContentFixMediaNeed[];
  unit: FixUnit;
};

/** Reads what one change touches now and returns what it would write. */
export type ChangeResolver = (db: TransactionClient) => Promise<Resolution<unknown>>;

export function proposedChange(change: unknown): ChangeResolver {
  return (db) => prepareProposedChange(db, change);
}

export function storedChange(change: StoredChange): ChangeResolver {
  return (db) => findStoredHandler(change).reprepare(db, change);
}

export function inverseChanges(original: {
  changes: unknown;
  decidedAt: Date | null;
  id: string;
  media: unknown;
}): ChangeResolver[] {
  const media = new Map(
    readContentFixMedia(original.media).flatMap(({ need, result }) =>
      !result || result === "failed" ? [] : [[need.key, result] as const],
    ),
  );

  const context = { fixId: original.id, media, now: original.decidedAt ?? new Date() };

  return contentFixChangesSchema
    .parse(original.changes)
    .map((change) => (db) => findStoredHandler(change).revert(db, change, context));
}

export function targetsOf(change: StoredChange): FixTarget[] {
  return findStoredHandler(change).targets(change);
}

function targetKey({ id, model, part }: FixTarget): string {
  return `${model}:${id}:${part}`;
}

/** Two changes of one fix writing the same thing would leave only the last one's value. */
function overlapProblem(changes: readonly StoredChange[]): string | null {
  const keys = changes.flatMap((change) => [
    ...new Set(targetsOf(change).map((target) => targetKey(target))),
  ]);

  return new Set(keys).size === keys.length
    ? null
    : "Each row appears once in a fix; put all of a row's fields in one change.";
}

function readBasis(content: unknown): { position: number; quote: string } | null {
  const basis = isJsonObject(content) ? content.basis : null;

  return isJsonObject(basis) &&
    typeof basis.position === "number" &&
    typeof basis.quote === "string"
    ? { position: basis.position, quote: basis.quote }
    : null;
}

/** A question shows the sentence of an earlier screen that decides it, so that sentence must stay. */
async function quoteProblem(
  db: TransactionClient,
  { contents, lessonId }: { contents: ReadonlyMap<string, Json>; lessonId: string },
): Promise<string | null> {
  if (contents.size === 0) {
    return null;
  }

  const steps = await db.step.findMany({
    select: { content: true, id: true, kind: true, position: true },
    where: { lessonId, ...CURRENT_STEPS },
  });

  const screens = steps.map((step) => ({
    ...step,
    content: contents.get(step.id) ?? step.content,
  }));

  const byPosition = new Map(screens.map((screen) => [screen.position, screen]));

  const broken = screens.find((screen) => {
    const basis = readBasis(screen.content);
    const reading = basis ? byPosition.get(basis.position) : undefined;

    if (!basis || (!contents.has(screen.id) && !(reading && contents.has(reading.id)))) {
      return false;
    }

    const texts = getScreenReadingTexts(reading);
    return !texts || !holdsQuote({ quote: basis.quote, texts });
  });

  const basis = broken ? readBasis(broken.content) : null;

  return broken && basis
    ? `The question on screen ${String(broken.position)} quotes "${basis.quote}", which screen ${String(basis.position)} would no longer say. Fix both screens together.`
    : null;
}

function screenContents(changes: readonly StoredChange[]): Map<string, Json> {
  return new Map(
    changes.flatMap((change) =>
      (change.op === "set" || change.op === "setOptions") && change.model === "Step"
        ? change.fields.map((field) => [change.id, field.after] as const)
        : [],
    ),
  );
}

function variantIds(changes: readonly StoredChange[]): string[] {
  return changes.filter((change) => change.model === "StepVariant").map((change) => change.id);
}

/** A screen's versions for a field or tool are rows of their own, which a fix sets or leaves. */
async function keptVariantEffects(
  db: TransactionClient,
  changes: readonly StoredChange[],
): Promise<ContentFixEffect[]> {
  const stepIds = [...screenContents(changes).keys()];

  if (stepIds.length === 0) {
    return [];
  }

  const kept = await db.stepVariant.findMany({
    select: { stepId: true },
    where: { id: { notIn: variantIds(changes) }, stepId: { in: stepIds } },
  });

  return stepIds.flatMap((stepId) => {
    const count = kept.filter((variant) => variant.stepId === stepId).length;
    return count > 0 ? [{ count, kind: "variantsKept" as const, stepId }] : [];
  });
}

function uniqueEffects(effects: readonly ContentFixEffect[]): ContentFixEffect[] {
  const seen = new Set<string>();

  return effects.filter((effect) => {
    const key = JSON.stringify(effect);
    const isNew = !seen.has(key);
    seen.add(key);
    return isNew;
  });
}

/** Applying a screen fix deletes that screen's answer explanations, so the same fix can't edit one. */
async function deletedExplanationProblem(
  db: TransactionClient,
  changes: readonly StoredChange[],
): Promise<string | null> {
  const explanationIds = changes
    .filter((change) => change.model === "AnswerExplanation")
    .map((change) => change.id);

  if (explanationIds.length === 0) {
    return null;
  }

  const itemIds = changes
    .filter((change) => change.op === "set" && change.model === "Item")
    .map((change) => change.id);

  const deleted = await db.answerExplanation.findFirst({
    select: { id: true },
    where: {
      OR: [
        { stepId: { in: [...screenContents(changes).keys()] } },
        { step: { variants: { some: { id: { in: variantIds(changes) } } } } },
        { itemId: { in: itemIds } },
      ],
      id: { in: explanationIds },
    },
  });

  return deleted
    ? `Fixing a screen or a question deletes its saved answer explanations, AnswerExplanation ${deleted.id} among them. Leave that change out; a new one is written from the fixed content.`
    : null;
}

async function optionsVariantProblem(
  db: TransactionClient,
  changes: readonly StoredChange[],
): Promise<string | null> {
  const steps = changes.filter((change) => change.model === "Step" && change.op === "setOptions");

  const changedVariants = await db.stepVariant.findMany({
    select: { stepId: true },
    where: {
      id: {
        in: changes
          .filter((change) => change.model === "StepVariant" && change.op === "setOptions")
          .map((change) => change.id),
      },
    },
  });

  const stepIds = [
    ...new Set([
      ...steps.map((step) => step.id),
      ...changedVariants.map((variant) => variant.stepId),
    ]),
  ];

  const variants = await db.stepVariant.findMany({
    select: { id: true },
    where: { stepId: { in: stepIds } },
  });

  const missing = variants.find(
    (variant) =>
      !changes.some(
        (change) =>
          change.model === "StepVariant" && change.op === "setOptions" && change.id === variant.id,
      ),
  );

  return missing
    ? `setOptions must include every variant; include StepVariant ${missing.id}.`
    : null;
}

async function unitProblem(
  db: TransactionClient,
  { changes, unit }: { changes: readonly StoredChange[]; unit: FixUnit },
): Promise<string | null> {
  if (unit.kind === "item") {
    return deletedExplanationProblem(db, changes);
  }

  if (unit.kind !== "lesson") {
    return null;
  }

  return (
    (changes.every((change) => change.model === "Lesson" && change.op === "setSkills")
      ? null
      : await lessonProblem(db, { lessonId: unit.id, outline: changesLessonOutline(changes) })) ??
    (await optionsVariantProblem(db, changes)) ??
    (await deletedExplanationProblem(db, changes)) ??
    (await numericScreenProblem(db, changes)) ??
    quoteProblem(db, { contents: screenContents(changes), lessonId: unit.id })
  );
}

type ResolvedFix = Omit<PreparedFix, "effects"> & { changeEffects: ContentFixEffect[] };

/**
 * Reads every row the changes touch and returns what the server will write: each field's value as
 * stored now and as fixed. Proposing and approving both run it, so a rule added later applies to
 * fixes already waiting.
 */
export async function resolveContentFix(
  db: TransactionClient,
  resolvers: readonly ChangeResolver[],
): Promise<Refusal | { fix: ResolvedFix; ok: true }> {
  const resolved = await Promise.all(resolvers.map((resolve) => resolve(db)));

  const refused = resolved.flatMap((change, index) =>
    change.ok
      ? []
      : [resolved.length === 1 ? change.problem : `changes[${String(index)}]: ${change.problem}`],
  );

  if (refused.length > 0) {
    return refuse(refused.join("\n"));
  }

  const accepted = resolved.filter((change) => change.ok);
  const [first] = accepted;
  const units = new Set(accepted.map((change) => `${change.unit.kind}:${change.unit.id}`));

  if (!first || units.size !== 1) {
    return refuse(
      "One fix changes one thing: a lesson with its screens, a word or sentence with the lesson rows that use it, or one row of another model. Split it into one fix each.",
    );
  }

  const stored = contentFixChangesSchema.parse(accepted.map((change) => change.stored));

  const problem =
    overlapProblem(stored) ?? (await unitProblem(db, { changes: stored, unit: first.unit }));

  if (problem) {
    return refuse(problem);
  }

  const needs = accepted
    .flatMap((change) => change.media ?? [])
    .map((need) => normalizeContentFixMediaNeed(need));

  const media = new Map(needs.map((need) => [need.key, need]));
  const conflicting = needs.find((need) => !isDeepStrictEqual(media.get(need.key), need));

  if (conflicting) {
    return refuse(`The same media key has different inputs: ${conflicting.key}.`);
  }

  return {
    fix: {
      changeEffects: accepted.flatMap((change) => change.effects),
      changes: stored,
      media: [...media.values()],
      unit: first.unit,
    },
    ok: true,
  };
}

/**
 * What applying a resolved fix also does, which the approver reads. Approving only resolves it: a
 * word's effects read every lesson of its language, too slow for that transaction.
 */
async function withEffects(
  db: TransactionClient,
  { changeEffects, changes, media, unit }: ResolvedFix,
): Promise<PreparedFix> {
  const lessonVersion: ContentFixEffect[] =
    unit.kind === "lesson" && changes.some((change) => changesLearnerLesson(change))
      ? [{ kind: "lessonVersion", lessonId: unit.id }]
      : [];

  const effects = [
    ...lessonVersion,
    ...changeEffects,
    ...(await keptVariantEffects(db, changes)),
    ...(isVocabularyUnit(unit) ? await vocabularyEffects(db, { changes, unit }) : []),
  ];

  return { changes, effects: uniqueEffects(effects), media, unit };
}

/**
 * Resolves a batch's fixes from one snapshot, so a shared row another writer changes between two
 * reads of a fix, such as a word getting its recording, can't refuse it. Effects are read after.
 */
export async function prepareContentFixes(
  batch: readonly (readonly ChangeResolver[])[],
): Promise<(Refusal | { fix: PreparedFix; ok: true })[]> {
  const resolved = await prisma.$transaction(
    (tx) => Promise.all(batch.map((resolvers) => resolveContentFix(tx, resolvers))),
    { isolationLevel: "RepeatableRead" },
  );

  return Promise.all(
    resolved.map(async (result) =>
      result.ok ? { fix: await withEffects(prisma, result.fix), ok: true as const } : result,
    ),
  );
}
