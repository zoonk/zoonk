import { isDeepStrictEqual } from "node:util";
import { type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { findPictureIds, namedIcons } from "../../library/drawings/drawing-pictures";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { getScreenReadingTexts, holdsQuote } from "../../library/steps/question-bases";
import { type ContentFixEffect, type StoredChange, contentFixChangesSchema } from "../contract";
import { type FixTarget } from "../handlers/fix-handler";
import { numericScreenProblem } from "../handlers/numeric-screen";
import { findStoredHandler, prepareProposedChange } from "../handlers/registry";
import {
  type ContentFixMediaNeed,
  normalizeContentFixMediaNeed,
  readContentFixMedia,
} from "../media-schema";
import { drawnLessonProblem } from "./drawn-lesson-problem";
import { type FixScope, toWriter } from "./fix-scope";
import { changesLessonOutline, changesLessonPlan, lessonProblem } from "./lesson-problem";
import { changesLearnerLesson } from "./lesson-version-effect";
import { findLessonsShowing, lessonsUpdatedEffect } from "./lessons-showing";
import {
  type FixUnit,
  type Json,
  type ProposedDrawing,
  type Refusal,
  type Resolution,
  refuse,
} from "./resolved-change";
import { isVocabularyUnit, vocabularyEffects } from "./vocabulary-unit";

export type PreparedFix = {
  changes: StoredChange[];
  drawings: ProposedDrawing[];
  effects: ContentFixEffect[];
  media: ContentFixMediaNeed[];
  unit: FixUnit;
};

/** Reads what one change touches now and returns what it would write. */
export type ChangeResolver = (db: TransactionClient) => Promise<Resolution<unknown>>;

export function proposedChange(change: unknown, scope: FixScope): ChangeResolver {
  return (db) => prepareProposedChange(db, change, scope);
}

export function storedChange(change: StoredChange, scope: FixScope): ChangeResolver {
  return (db) => findStoredHandler(change).reprepare(db, change, scope);
}

export function inverseChanges(
  original: { changes: unknown; decidedAt: Date | null; id: string; media: unknown },
  scope: FixScope,
): ChangeResolver[] {
  const media = new Map(
    readContentFixMedia(original.media).flatMap(({ need, result }) =>
      !result || result === "failed" ? [] : [[need.key, result] as const],
    ),
  );

  const context = {
    fixId: original.id,
    media,
    now: original.decidedAt ?? new Date(),
    writer: toWriter(scope),
  };

  return contentFixChangesSchema
    .parse(original.changes)
    .map((change) => (db) => findStoredHandler(change).revert(db, change, context, scope));
}

export function targetsOf(change: StoredChange): FixTarget[] {
  return findStoredHandler(change).targets(change);
}

export function writtenKeys(changes: readonly StoredChange[]): Set<string> {
  return new Set(
    changes.flatMap((change) =>
      targetsOf(change).map(({ id, model, part }) => `${model} ${id} ${part}`),
    ),
  );
}

/** Two changes of one fix writing the same thing would leave only the last one's value. */
function overlapProblem(changes: readonly StoredChange[]): string | null {
  const keys = changes.flatMap((change) => [...writtenKeys([change])]);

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

  const steps = await db.query.steps.findMany({
    columns: { content: true, id: true, kind: true, position: true },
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

/** The screens a change rewrites, as they are and as it leaves them. */
function rewrittenScreens(change: StoredChange): { after: object[]; before: object[] } {
  if (change.op === "setScreens") {
    return { after: change.after.screens, before: change.before.screens };
  }

  const fields = change.model === "Step" && "fields" in change ? change.fields : [];

  return {
    after: fields.map(({ after }) => ({ content: after })),
    before: fields.map(({ before }) => ({ content: before })),
  };
}

/** Screens look their pictures up by name, so adding one the library lacks leaves an empty place. */
async function missingPictureProblem(
  db: TransactionClient,
  changes: readonly StoredChange[],
): Promise<string | null> {
  const screens = changes.map((change) => rewrittenScreens(change));
  const shown = new Set(screens.flatMap(({ before }) => before.flatMap((one) => namedIcons(one))));

  const added = screens
    .flatMap(({ after }) => after.flatMap((one) => namedIcons(one)))
    .filter((name) => !shown.has(name));

  const ids = await findPictureIds(added, db);
  const missing = added.find((name) => !ids[name]);

  return missing === undefined
    ? null
    : `There's no picture called “${missing}”: name one from the library.`;
}

/** Applying a screen fix deletes what our models explained about it, so the same fix can't edit one. */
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

  const deleted = await db.query.answerExplanations.findFirst({
    columns: { id: true },
    where: {
      OR: [
        { stepId: { in: [...screenContents(changes).keys()] } },
        { itemId: { in: [...itemIds] } },
      ],
      id: { in: [...explanationIds] },
      model: { ne: COMPANY_WRITER },
    },
  });

  return deleted
    ? `Fixing a screen or a question deletes its saved answer explanations, AnswerExplanation ${deleted.id} among them. Leave that change out; a new one is written from the fixed content.`
    : null;
}

/** Each decides whether its row exists at all, so nothing else changes that row in the same fix. */
const STANDALONE_OPS: ReadonlySet<string> = new Set(["archive", "create", "restore"]);

/** A wording is checked against the exam as stored, so the exam can't change under it. */
function examWordsProblem(changes: readonly StoredChange[]): string | null {
  const words = changes.filter((change) => change.model === "ExamBlueprintWords");

  return words.length > 0 && words.length < changes.length
    ? "This changes both an exam and its wording. Propose the exam first, and the wording once it's approved."
    : null;
}

async function unitProblem(
  db: TransactionClient,
  { changes, scope, unit }: { changes: readonly StoredChange[]; scope: FixScope; unit: FixUnit },
): Promise<string | null> {
  if (unit.kind === "item") {
    return deletedExplanationProblem(db, changes);
  }

  if (unit.kind === "examBlueprint") {
    return examWordsProblem(changes);
  }

  if (unit.kind !== "lesson" || changes.some((change) => STANDALONE_OPS.has(change.op))) {
    return null;
  }

  return (
    (changes.every((change) => change.model === "Lesson" && change.op === "setSkills")
      ? null
      : await lessonProblem(db, {
          lessonId: unit.id,
          outline: changesLessonOutline(changes),
          plan: changesLessonPlan(changes),
          scope,
          whole: changes.some((change) => change.op === "setScreens"),
        })) ??
    (await drawnLessonProblem(db, { changes, lessonId: unit.id })) ??
    (await deletedExplanationProblem(db, changes)) ??
    (await numericScreenProblem(db, changes)) ??
    (await missingPictureProblem(db, changes)) ??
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
  scope: FixScope,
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

  if (stored.length > 1 && stored.some((change) => change.op === "mergeInto")) {
    return refuse("A vocabulary merge must be the only change in its fix.");
  }

  if (stored.length > 1 && stored.some((change) => STANDALONE_OPS.has(change.op))) {
    return refuse("Adding or archiving something must be the only change in its fix.");
  }

  const problem =
    overlapProblem(stored) ?? (await unitProblem(db, { changes: stored, scope, unit: first.unit }));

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
      drawings: accepted.flatMap((change) => change.drawing ?? []),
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
export async function withEffects(
  db: TransactionClient,
  { changeEffects, changes, drawings, media, unit }: ResolvedFix,
): Promise<PreparedFix> {
  const lessonVersion: ContentFixEffect[] =
    unit.kind === "lesson" && changes.some((change) => changesLearnerLesson(change))
      ? [{ kind: "lessonVersion", lessonId: unit.id }]
      : [];

  const effects = [
    ...lessonVersion,
    ...changeEffects,
    ...(isVocabularyUnit(unit) ? await vocabularyEffects(db, { changes, unit }) : []),
    ...(changes.some((change) => change.op === "redraw" || change.op === "restoreDrawing")
      ? lessonsUpdatedEffect(await findLessonsShowing(db, { id: unit.id, kind: "lessonIcon" }))
      : []),
  ];

  return {
    changes,
    drawings,
    effects: uniqueBy(effects, (effect) => JSON.stringify(effect)),
    media,
    unit,
  };
}
