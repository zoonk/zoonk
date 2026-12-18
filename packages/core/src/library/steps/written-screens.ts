import { SIMULATION_TEMPLATE } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type LessonVisual } from "@zoonk/ai/tasks/visuals/visual-schema";
import { type StepKind } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getOptionId, shuffleAnswerOptions } from "../_utils/answer-options";
import { validateActivity, validateExploreActivity } from "../activities/validate-activity";
import { type DrawnScreen } from "../quality/drawn-screens";
import { readWrittenSimulation } from "../simulations/written-simulation";
import { type SourceVersion } from "../sources/content-review-flags";
import { type MathCheckInput, toMathCheckContent } from "./_utils/math-check-content";
import { describeContentIssues, safeParseStepContent } from "./contract/step-contract";

export type ScreenMathItem = Omit<MathCheckInput, "correctReason">;

export type ConvertedScreen =
  | {
      ok: true;
      kind: StepKind;
      content: object;
      mathItem: ScreenMathItem | null;
      sources?: SourceVersion[];
      standsAlone?: boolean;
    }
  | { ok: false; problems: string[] };

type ConvertOptions = { language: string; allowImage: boolean };

function optional(key: string, value: string | null | undefined): Record<string, string> {
  const cleaned = value?.trim();
  return cleaned ? { [key]: cleaned } : {};
}

function imageField(
  screen: { image: { alt: string; parts?: string[] | null; prompt: string } | null },
  allowImage: boolean,
) {
  if (!allowImage || !screen.image) {
    return {};
  }

  const { alt, parts, prompt } = screen.image;

  return {
    image: {
      alt: alt.trim(),
      ...(parts ? { parts: parts.map((part) => part.trim()) } : {}),
      prompt: prompt.trim(),
    },
  };
}

function pictureField(
  option: { picture?: { alt: string; prompt: string } | null },
  allowImage: boolean,
) {
  return allowImage && option.picture
    ? { picture: { alt: option.picture.alt.trim(), prompt: option.picture.prompt.trim() } }
    : {};
}

function visualField(screen: { visual: LessonVisual | null }) {
  return screen.visual ? { visual: screen.visual } : {};
}

export function checkWrittenExplore(explore: { content: string; template: string }) {
  const parsed = parseActivityJson(explore.content);

  if (!parsed.ok) {
    return { issues: [`The explore isn't valid JSON: ${parsed.error}.`], ok: false as const };
  }

  const value = isJsonObject(parsed.value) ? parsed.value : {};

  const validated = validateExploreActivity({
    basis: value.basis,
    data: value.data,
    fields: value.fields,
    template: explore.template,
  });

  return validated.ok
    ? { content: validated.content, ok: true as const }
    : {
        issues: validated.issues.map((item) =>
          item.path ? `${item.path}: ${item.message}` : item.message,
        ),
        ok: false as const,
      };
}

function exploreField(explore: { content: string; template: string } | null) {
  const checked = explore ? checkWrittenExplore(explore) : null;
  return checked?.ok ? { explore: checked.content } : {};
}

type WrittenConsequence = Extract<
  DrawnScreen,
  { kind: "decision" }
>["options"][number]["consequence"];

function toConsequence({ kind, quote, text }: WrittenConsequence) {
  return {
    kind,
    ...(quote
      ? {
          quote: {
            ...optional("limit", quote.limit),
            ...optional("source", quote.source),
            text: quote.quote.trim(),
          },
        }
      : {}),
    text: text.trim(),
  };
}

function toTeachingContent(
  screen: Exclude<DrawnScreen, { kind: "activity" | "mathCheck" }>,
  allowImage: boolean,
): { kind: StepKind; content: object } {
  switch (screen.kind) {
    case "hookGuess":
      return {
        content: {
          ...imageField(screen, allowImage),
          options: shuffleAnswerOptions(screen.options).map((option, index) => ({
            id: getOptionId(index),
            isCorrect: option.isCorrect,
            text: option.text.trim(),
          })),
          question: screen.question.trim(),
          reveal: screen.reveal.trim(),
          variant: "guess",
          ...visualField(screen),
        },
        kind: "hook",
      };
    case "decision": {
      const sound = screen.options.find((option) => option.isSound);

      return {
        content: {
          ...optional("context", screen.context),
          ...imageField(screen, allowImage),
          options: shuffleAnswerOptions(
            screen.options.map((option) => ({ ...option, isCorrect: option.isSound })),
          ).map((option, index) => ({
            consequence: toConsequence(option.consequence),
            id: getOptionId(index),
            isCorrect: option.isCorrect,
            text: option.text.trim(),
          })),
          question: screen.instruction.trim(),
          reveal: sound?.consequence.text.trim() ?? "",
          variant: "guess",
          ...visualField(screen),
        },
        kind: "hook",
      };
    }
    case "wayBack":
      // A way back is resolved into its decision before conversion; alone it has no content.
      return { content: {}, kind: "hook" };
    case "hookText":
      return {
        content: {
          ...imageField(screen, allowImage),
          text: screen.text.trim(),
          variant: "text",
          ...visualField(screen),
        },
        kind: "hook",
      };
    case "explanation":
      return {
        content: {
          ...imageField(screen, allowImage),
          ...(screen.everydayExample?.trim()
            ? { exampleLineSlot: { line: screen.everydayExample.trim() } }
            : {}),
          ...exploreField(screen.explore),
          text: screen.text.trim(),
          ...optional("title", screen.title),
          ...visualField(screen),
        },
        kind: "explanation",
      };
    case "workedExample":
      return {
        content: {
          ...imageField(screen, allowImage),
          problem: screen.problem.trim(),
          result: screen.result.trim(),
          steps: screen.steps.map((step) => ({
            ...optional("math", step.math),
            text: step.text.trim(),
          })),
          ...optional("title", screen.title),
          ...visualField(screen),
        },
        kind: "workedExample",
      };
    case "check":
      return {
        content: {
          basis: null,
          ...optional("context", screen.context),
          ...imageField(screen, allowImage),
          options: shuffleAnswerOptions(screen.options).map((option, index) => ({
            id: getOptionId(index),
            isCorrect: option.isCorrect,
            ...pictureField(option, allowImage),
            reason: option.reason.trim(),
            text: option.text.trim(),
          })),
          question: screen.question.trim(),
          ...visualField(screen),
        },
        kind: "check",
      };
    case "typedAnswer": {
      const acceptedAnswers = screen.acceptedAnswers
        .map((answer) => answer.trim())
        .filter((answer) => answer.length > 0);

      return {
        content: {
          basis: null,
          ...(acceptedAnswers.length > 0 ? { acceptedAnswers } : {}),
          ...optional("context", screen.context),
          keyPoints: screen.keyPoints.map((point) => point.trim()),
          question: screen.question.trim(),
          sampleAnswer: screen.sampleAnswer.trim(),
          ...visualField(screen),
        },
        kind: "typedAnswer",
      };
    }
    default:
      throw new Error("Unknown written screen kind.");
  }
}

function parseActivityJson(
  text: string,
): { ok: true; value: unknown } | { ok: false; error: string } {
  try {
    return { ok: true, value: JSON.parse(text) };
    // oxlint-disable-next-line zoonk/no-silent-catch -- A screen the model wrote that isn't JSON is a failed check, returned with its message.
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error), ok: false };
  }
}

function toActivityStep(screen: Extract<DrawnScreen, { kind: "activity" }>): ConvertedScreen {
  if (screen.template === SIMULATION_TEMPLATE) {
    const read = readWrittenSimulation(screen.content);

    return read.ok
      ? { content: read.content, kind: "simulation", mathItem: null, ok: true }
      : { ok: false, problems: read.problems };
  }

  const parsed = parseActivityJson(screen.content);

  if (!parsed.ok) {
    return { ok: false, problems: [`The activity content isn't valid JSON: ${parsed.error}.`] };
  }

  const value = typeof parsed.value === "object" && parsed.value !== null ? parsed.value : {};
  const validated = validateActivity({ ...value, template: screen.template });

  return validated.ok
    ? { content: validated.content, kind: "activity", mathItem: null, ok: true }
    : {
        ok: false,
        problems: validated.issues.map((issue) =>
          issue.path ? `${issue.path}: ${issue.message}` : issue.message,
        ),
      };
}

function toValidatedStep({
  content,
  kind,
  mathItem,
}: {
  content: object;
  kind: StepKind;
  mathItem: ScreenMathItem | null;
}): ConvertedScreen {
  const parsed = safeParseStepContent(kind, content);

  return parsed.success
    ? { content: parsed.data, kind, mathItem, ok: true }
    : { ok: false, problems: describeContentIssues(parsed.error) };
}

export function toStepContent(screen: DrawnScreen, options: ConvertOptions): ConvertedScreen {
  if (screen.kind === "activity") {
    return toActivityStep(screen);
  }

  if (screen.kind === "mathCheck") {
    const converted = toMathCheckContent({ input: screen, language: options.language });

    return converted.ok
      ? toValidatedStep({
          content: { ...converted.content, ...imageField(screen, options.allowImage) },
          kind: "check",
          mathItem: converted.item,
        })
      : converted;
  }

  const converted = toValidatedStep({
    ...toTeachingContent(screen, options.allowImage),
    mathItem: null,
  });

  return converted.ok && screen.kind === "check"
    ? {
        ...converted,
        standsAlone:
          screen.standsAlone === true &&
          !screen.image &&
          !screen.options.some((option) => option.picture),
      }
    : converted;
}
