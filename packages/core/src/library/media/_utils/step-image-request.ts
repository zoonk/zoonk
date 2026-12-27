import { type CountedThings } from "@zoonk/ai/tasks/images/counted-things";
import { type StepKind } from "@zoonk/db";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { labeledPictureRequest } from "../../activities/templates/labeled-diagram";
import { safeParseStepContent } from "../../steps/contract/step-contract";

const SCREEN_TEXT_FIELDS = [
  "title",
  "question",
  "prompt",
  "context",
  "problem",
  "text",
  "reveal",
] as const;

export type StepImageRequest = {
  alt: string;
  counted?: CountedThings;
  parts: readonly string[] | null;
  prompt: string;
  screenText: string;
};

type StepWithContent = { content: unknown; kind: StepKind };

/**
 * What decides a step's picture: its prompt, alt and numbered parts, so a drawing is reused only
 * where all three match (a lesson copies a picture it keeps across screens whole). Null without one.
 */
export function getPictureKey(step: StepWithContent): string | null {
  const request = getStepImageRequest(step);

  return request
    ? JSON.stringify([
        request.prompt,
        request.alt,
        request.parts,
        ...(request.counted ? [request.counted] : []),
      ])
    : null;
}

/**
 * The steps that ask for the same picture as `step` (itself included), so a picture the lesson
 * keeps across screens is drawn once and shown on each of them.
 */
export function findStepsSharingPicture<STEP extends StepWithContent>({
  step,
  steps,
}: {
  step: StepWithContent;
  steps: readonly STEP[];
}): STEP[] {
  const key = getPictureKey(step);
  return key === null ? [] : steps.filter((other) => getPictureKey(other) === key);
}

function getScreenText(content: Record<string, unknown>): string {
  return SCREEN_TEXT_FIELDS.map((field) => content[field])
    .filter((value): value is string => typeof value === "string")
    .join("\n");
}

/** What a screen that's heard says isn't beside its picture, and would only have more drawn in it. */
function isHeard(content: Record<string, unknown>): boolean {
  return content.heard !== undefined;
}

export function getStepImageRequest({
  content,
  kind,
}: {
  content: unknown;
  kind: StepKind;
}): StepImageRequest | null {
  const parsed = safeParseStepContent(kind, content);

  if (!parsed.success) {
    return null;
  }

  const labeled = labeledDiagramFields({ content, kind });

  if (labeled) {
    const request = labeledPictureRequest(labeled);
    return { ...request, screenText: getScreenText(parsed.data) };
  }

  const image = "image" in parsed.data ? parsed.data.image : null;

  if (!image || !("alt" in image)) {
    return null;
  }

  return {
    alt: image.alt,
    ...(image.counted && { counted: image.counted }),
    parts: "parts" in image ? (image.parts ?? null) : null,
    prompt: image.prompt,
    screenText: isHeard(parsed.data) ? "" : getScreenText(parsed.data),
  };
}

function withDiagramPicture({
  content,
  kind,
  value,
}: {
  content: JsonObject;
  kind: StepKind;
  value: JsonObject | null;
}): JsonObject | null {
  if (
    kind === "activity" &&
    content.template === "labeledDiagram" &&
    isJsonObject(content.fields)
  ) {
    return { ...content, fields: { ...content.fields, picture: value } };
  }

  const { explore } = content;

  if (
    kind === "explanation" &&
    isJsonObject(explore) &&
    explore.template === "labeledDiagram" &&
    isJsonObject(explore.fields)
  ) {
    return { ...content, explore: { ...explore, fields: { ...explore.fields, picture: value } } };
  }

  return null;
}

/**
 * A screen's content asking for `picture`. A labeled diagram numbers its own parts on the picture
 * its fields ask for, so the request goes there; any other screen asks in its `image`.
 */
export function withPictureRequest({
  content,
  kind,
  picture,
}: {
  content: JsonObject;
  kind: StepKind;
  picture: { alt: string; prompt: string; parts?: string[] };
}): { content: JsonObject; diagram: boolean } {
  const { parts: _parts, ...request } = picture;
  const diagram = withDiagramPicture({ content, kind, value: request });

  return diagram
    ? { content: diagram, diagram: true }
    : { content: { ...content, image: picture }, diagram: false };
}

export function withoutPictureRequest({
  content,
  kind,
}: {
  content: JsonObject;
  kind: StepKind;
}): JsonObject {
  const { image: _image, ...rest } = content;
  return withDiagramPicture({ content: rest, kind, value: null }) ?? rest;
}

function labeledDiagramFields({ content, kind }: { content: unknown; kind: StepKind }) {
  if (kind === "activity") {
    const parsed = safeParseStepContent("activity", content);
    return parsed.success && parsed.data.template === "labeledDiagram" ? parsed.data.fields : null;
  }

  if (kind === "explanation") {
    const parsed = safeParseStepContent("explanation", content);
    const explore = parsed.success ? parsed.data.explore : undefined;

    return explore?.template === "labeledDiagram" ? explore.fields : null;
  }

  return null;
}

export type OptionPictureRequest = {
  alt: string;
  counted?: CountedThings;
  optionId: string;
  prompt: string;
  screenText: string;
};

export function getOptionPictureRequests({
  content,
  kind,
}: {
  content: unknown;
  kind: StepKind;
}): OptionPictureRequest[] {
  if (kind === "activity") {
    const parsed = safeParseStepContent("activity", content);

    if (parsed.success && parsed.data.template === "sketch") {
      const { fields, prompt, check } = parsed.data;

      return [
        { ...fields.reference, optionId: "reference", screenText: prompt },
        {
          ...fields.construction,
          optionId: "construction",
          screenText: check.kind === "explore" ? check.explanation : fields.comparison,
        },
      ];
    }
  }

  if (kind !== "check") {
    return [];
  }

  const parsed = safeParseStepContent("check", content);

  if (!parsed.success) {
    return [];
  }

  const screenText = isHeard(parsed.data)
    ? ""
    : [parsed.data.context, parsed.data.question].filter(Boolean).join("\n");

  return parsed.data.options.flatMap((option) =>
    option.picture
      ? [
          {
            alt: option.picture.alt,
            ...(option.picture.counted && { counted: option.picture.counted }),
            optionId: option.id,
            prompt: option.picture.prompt,
            screenText,
          },
        ]
      : [],
  );
}
