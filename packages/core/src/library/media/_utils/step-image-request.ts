import { type CountedThings } from "@zoonk/ai/tasks/images/counted-things";
import { type StepKind } from "@zoonk/db";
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

export type OptionPictureRequest = {
  alt: string;
  counted?: CountedThings;
  optionId: string;
  prompt: string;
  screenText: string;
};

function readChoice({ content, kind }: StepWithContent) {
  if (kind === "check") {
    const { data } = safeParseStepContent("check", content);
    return data ?? null;
  }

  if (kind !== "hook") {
    return null;
  }

  const { data } = safeParseStepContent("hook", content);
  return data?.variant === "guess" ? { ...data, context: null } : null;
}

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

  const asked = readChoice({ content, kind });

  if (!asked) {
    return [];
  }

  const screenText = isHeard(asked)
    ? ""
    : [asked.context, asked.question].filter(Boolean).join("\n");

  return asked.options.flatMap((option) =>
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
