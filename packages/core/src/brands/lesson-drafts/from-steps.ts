import { type Step } from "@zoonk/db";
import { withoutBold } from "@zoonk/utils/bold-parts";
import { formatLocalizedNumber } from "@zoonk/utils/localized-number";
import { toOriginId } from "../../content-fixes/_utils/origin-id";
import { safeParseStepContent } from "../../library/steps/contract/step-contract";
import { toShownAddress } from "./action-address";
import { type DraftScreen, type LessonDraft } from "./draft-contract";

type LiveStep = Pick<Step, "content" | "id" | "kind" | "mediaAssetId" | "originId"> & {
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

/** A bar's number as someone would type it: “35%”, “2.5 h”. */
function toTyped({ language, unit, value }: { language: string; unit: string; value: number }) {
  const space = /^\p{L}/u.test(unit) ? " " : "";
  return `${formatLocalizedNumber({ locale: language, value })}${space}${unit}`;
}

function readExplanation(step: LiveStep, id: string, language: string): DraftScreen | null {
  const { data } = safeParseStepContent("explanation", step.content);

  if (!data) {
    return null;
  }

  const { compare, frame, image, ring, text, visual } = data;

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
        value: toTyped({
          language,
          unit: visual.unit ?? "",
          value: visual.series[0]?.values[index] ?? 0,
        }),
      })),
      id,
      source: visual.source ?? "",
      text,
      type: "bars",
    };
  }

  return {
    alt: readAlt(image?.alt, text),
    frame: frame ?? null,
    id,
    pictureId: step.mediaAssetId,
    ring: ring ?? null,
    text,
    type: "picture",
  };
}

/** One nobody described says what its line does, so it changes with the line. */
function readAlt(alt: string | undefined, line: string): string {
  return alt === undefined || alt === withoutBold(line).trim() ? "" : alt;
}

/** Null for a kind of screen a page's lesson doesn't have. */
function readScreen(step: LiveStep, language: string): DraftScreen | null {
  const id = toOriginId(step);

  if (step.kind === "hook") {
    return readGuess(step, id);
  }

  return step.kind === "explanation" ? readExplanation(step, id, language) : null;
}

/**
 * A lesson on the page as someone changes it. Null when it holds something its editor has no place
 * for, such as a lesson from before pages were made of pictures.
 */
export function toDraft({
  steps,
  ...lesson
}: Pick<LessonDraft, "kind" | "language" | "productId" | "title"> & {
  steps: readonly LiveStep[];
}): LessonDraft | null {
  const screens = steps.map((step) => readScreen(step, lesson.language));
  const last = steps.at(-1);

  const action = last && safeParseStepContent("explanation", last.content).data?.action;

  return screens.every((screen) => screen !== null)
    ? {
        ...lesson,
        action: { label: action?.label ?? "", url: action ? toShownAddress(action.url) : "" },
        problemId: null,
        screens,
      }
    : null;
}
