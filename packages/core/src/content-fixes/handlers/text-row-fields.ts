import { isDeepStrictEqual } from "node:util";
import { isJsonObject } from "@zoonk/utils/json";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { readSavedLessonMap } from "../../library/lessons/lesson-map";
import { type FieldChange } from "./fix-handler";
import { isCoverField } from "./lesson-cover-fields";

const nullableText = z.string().nullable();

/** A course may have no description, so reverting one added to it writes null again. */
export function isClearable({ field, model }: { field: string; model: string }): boolean {
  return model === "Course" ? field === "description" : field === "canDo" || isCoverField(field);
}

/** A course may have no description, so a fix can clear one. */
export function clearedDescription(fields: readonly { after: unknown; field: string }[]) {
  return fields.some(({ after, field }) => field === "description" && after === null)
    ? { description: null }
    : {};
}

export function textData(fields: readonly { after: unknown; field: string }[]) {
  const { description, summary, title } = Object.fromEntries(
    fields.map(({ after, field }) => [field, after] as const),
  );

  return {
    ...(typeof title === "string" ? { normalizedTitle: normalizeString(title), title } : {}),
    ...(typeof description === "string" ? { description } : {}),
    ...(isJsonObject(summary) ? { summary } : {}),
  };
}

export function extraData(fields: readonly FieldChange[]) {
  const values = Object.fromEntries(fields.map(({ field, after }) => [field, after]));

  return {
    ...(isJsonObject(values.landingPage) ? { landingPage: values.landingPage } : {}),
    ...(Array.isArray(values.objectives)
      ? { objectives: z.array(z.string()).parse(values.objectives) }
      : {}),
    ...(Array.isArray(values.relatedQuestions)
      ? { relatedQuestions: z.array(z.string()).parse(values.relatedQuestions) }
      : {}),
    ...("canDo" in values ? { canDo: nullableText.parse(values.canDo) } : {}),
    ...("coverLine" in values ? { coverLine: nullableText.parse(values.coverLine) } : {}),
    ...("iconId" in values ? { iconId: nullableText.parse(values.iconId) } : {}),
    ...("setTitle" in values ? { setTitle: nullableText.parse(values.setTitle) } : {}),
  };
}

export function summaryProblem({
  after,
  before,
}: {
  after: unknown;
  before: unknown;
}): string | null {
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
