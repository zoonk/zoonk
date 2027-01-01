import { type Step } from "@zoonk/db";
import { withoutBold } from "@zoonk/utils/bold-parts";
import { toOriginId } from "../../content-fixes/_utils/origin-id";
import { safeParseStepContent } from "../../library/steps/contract/step-contract";
import { toShownAddress } from "./action-address";
import { writeBarValue } from "./bar-value";
import { readCodeText } from "./code-text";
import { type DraftScreen, type LessonDraft } from "./draft-contract";
import { writePlacePath } from "./place-path";

export type LiveStep = Pick<Step, "content" | "id" | "kind" | "mediaAssetId" | "originId"> & {
  optionPictures: readonly { mediaAssetId: string; optionId: string }[];
};

function readGuess(step: LiveStep, id: string): DraftScreen | null {
  const { data } = safeParseStepContent("hook", step.content);

  if (data?.variant !== "guess") {
    return null;
  }

  const { options, question, reveal } = data;
  const said = { id, question, reveal };

  if (!options.some(({ picture }) => picture)) {
    return {
      ...said,
      options: options.map(({ id: key, isCorrect, text }) => ({ id: key, isCorrect, text })),
      type: "try",
    };
  }

  const pictures = new Map(
    step.optionPictures.map(({ mediaAssetId, optionId }) => [optionId, mediaAssetId]),
  );

  return {
    ...said,
    options: options.map(({ id: key, isCorrect, picture, text }) => ({
      alt: readAlt(picture?.alt, text),
      id: key,
      isCorrect,
      pictureId: pictures.get(key) ?? null,
      text,
    })),
    type: "which",
  };
}

function readSort(step: LiveStep, id: string): DraftScreen | null {
  const { data } = safeParseStepContent("activity", step.content);

  if (data?.template !== "categorize" || data.check.kind !== "interaction") {
    return null;
  }

  const { groups, items } = data.fields;

  return {
    cases: items,
    groups: groups.map(({ id: key, label }) => ({ id: key, name: label })),
    id,
    question: data.prompt,
    reveal: data.check.explanation,
    type: "sort",
  };
}

function readExplanation(step: LiveStep, id: string, language: string): DraftScreen | null {
  const { data } = safeParseStepContent("explanation", step.content);

  if (!data) {
    return null;
  }

  const { action, compare, frame, image, place, ring, text, visual } = data;
  const link = action ? { label: action.label, url: toShownAddress(action.url) } : null;

  if (compare) {
    return {
      id,
      others: compare.others.map((way, index) => ({ ...way, id: String(index) })),
      ours: compare.ours,
      text,
      type: "compare",
    };
  }

  if (visual?.kind === "chart") {
    return {
      bars: visual.categories.map((name, index) => ({
        id: String(index),
        name,
        value: writeBarValue({
          language,
          number: visual.series[0]?.values[index] ?? 0,
          unit: visual.unit ?? "",
        }),
      })),
      id,
      source: visual.source ?? "",
      text,
      type: "bars",
    };
  }

  const code = image ? null : readCodeText(text);

  if (code) {
    return { ...code, id, link, type: "code" };
  }

  if (!image && !place) {
    return { id, link, text, type: "words" };
  }

  return {
    alt: readAlt(image?.alt, text),
    frame: frame ?? null,
    id,
    link,
    pictureId: step.mediaAssetId,
    place: place ? { ...place, path: writePlacePath(place.path), value: place.value ?? "" } : null,
    ring: ring ?? null,
    text,
    type: "picture",
  };
}

/** One nobody described says what its line does, so it changes with the line. */
function readAlt(alt: string | undefined, line: string): string {
  return alt === undefined || alt === withoutBold(line).trim() ? "" : alt;
}

function readScreen(step: LiveStep, language: string): DraftScreen | null {
  const id = toOriginId(step);

  if (step.kind === "hook") {
    return readGuess(step, id);
  }

  if (step.kind === "activity") {
    return readSort(step, id);
  }

  return step.kind === "explanation" ? readExplanation(step, id, language) : null;
}

/** The screens of a lesson and what it leads to. Null when one holds something a draft has no place for. */
export function readLessonSteps(
  steps: readonly LiveStep[],
  language: string,
): Pick<LessonDraft, "action" | "screens"> | null {
  const screens = steps.map((step) => readScreen(step, language));

  if (!screens.every((screen) => screen !== null)) {
    return null;
  }

  // What the last screen opens is what the lesson leads to.
  const last = screens.at(-1);
  const link = last && "link" in last ? last.link : null;

  return {
    action: link ?? { label: "", url: "" },
    screens: screens.map((screen) =>
      screen === last && "link" in screen ? { ...screen, link: null } : screen,
    ),
  };
}

/**
 * A lesson on the page as someone changes it. Null for one its editor has no place for, such as a
 * lesson from before pages were made of pictures.
 */
export function toDraft({
  steps,
  ...lesson
}: Pick<LessonDraft, "cover" | "kind" | "language" | "productId" | "title"> & {
  steps: readonly LiveStep[];
}): LessonDraft | null {
  const read = readLessonSteps(steps, lesson.language);
  return read && { ...lesson, ...read, problemId: null };
}
