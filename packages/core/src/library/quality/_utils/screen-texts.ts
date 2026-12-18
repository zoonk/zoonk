import { type WrittenScreen } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { type TextLayout } from "@zoonk/utils/text-flaws";

export type ScreenText = {
  layout: TextLayout | null;
  prose: boolean;
  role?: "answer" | "distractor" | "feedback" | "question" | "rightOption";
  text: string;
};

const PROSE = { layout: "blocks", prose: true } as const;
const LABEL = { layout: "inline", prose: false } as const;
const FORMULA = { layout: null, prose: false } as const;

type TextKind = typeof FORMULA | typeof LABEL | typeof PROSE;
type TextMap = (entry: ScreenText) => string;
type TextRewrite = (text: string) => string;

function mapOptional(text: string | null, rewrite: (text: string) => string): string | null {
  return text === null ? null : rewrite(text);
}

function textRewrites(map: TextMap) {
  const as = (kind: TextKind, role?: ScreenText["role"]) => (text: string) =>
    text ? map({ ...kind, role, text }) : text;

  const [prose, label, formula] = [as(PROSE), as(LABEL), as(FORMULA)];

  const ask = as(PROSE, "question");
  const answer = as(PROSE, "answer");
  const feedback = as(PROSE, "feedback");

  const optionLabel = (correct: unknown) =>
    correct === false ? as(LABEL, "distractor") : as(LABEL, "rightOption");

  const reason = (correct: unknown) => (correct === true ? answer : feedback);

  return { answer, ask, feedback, formula, label, optionLabel, prose, reason };
}

type ActivityRewrites = ReturnType<typeof textRewrites>;

function mapProse(value: JsonObject, key: string, rewrite: TextRewrite): JsonObject {
  const text = value[key];
  return typeof text === "string" ? { ...value, [key]: rewrite(text) } : value;
}

function mapCheckProse(check: JsonObject, rewrites: ActivityRewrites): JsonObject {
  const { options } = check;
  const { answer, ask, optionLabel, prose, reason } = rewrites;
  const question = mapProse(check, "question", ask);

  return {
    ...mapProse(question, "explanation", check.kind === "numeric" ? answer : prose),
    ...(Array.isArray(options) && {
      options: options.map((option) => {
        if (!isJsonObject(option)) {
          return option;
        }

        const labeled = mapProse(option, "text", optionLabel(option.isCorrect));
        return mapProse(labeled, "reason", reason(option.isCorrect));
      }),
    }),
  };
}

function parseObject(content: string): JsonObject | null {
  try {
    const parsed: unknown = JSON.parse(content);
    return isJsonObject(parsed) ? parsed : null;
    // oxlint-disable-next-line zoonk/no-silent-catch -- A screen whose content isn't JSON has no object fields to map.
  } catch {
    return null;
  }
}

/**
 * Only an activity's prompt and check are prose every template shares. Its fields hold code,
 * expected output, trace values, data and labels other fields refer to, which code runs or
 * compares character for character, so they never change.
 */
function mapActivityProse({
  content,
  ...rewrites
}: ActivityRewrites & { content: string }): string {
  const parsed = parseObject(content);

  if (!parsed) {
    return content;
  }

  const { check } = parsed;

  const hasQuestion = isJsonObject(check) && (check.kind === "choice" || check.kind === "numeric");

  const prose = {
    ...mapProse(parsed, "prompt", hasQuestion ? rewrites.ask : rewrites.prose),
    ...(isJsonObject(check) && { check: mapCheckProse(check, rewrites) }),
  };

  const written = JSON.stringify(prose);
  return written === JSON.stringify(parsed) ? content : written;
}

export function mapScreenTexts(screen: WrittenScreen, map: TextMap): WrittenScreen {
  const rewrites = textRewrites(map);
  const { answer, ask, feedback, formula, label, optionLabel, prose, reason } = rewrites;

  switch (screen.kind) {
    case "hookGuess": {
      const [question, reveal] = [ask(screen.question), answer(screen.reveal)];

      const options = screen.options.map((option) => ({
        ...option,
        text: optionLabel(option.isCorrect)(option.text),
      }));

      return { ...screen, options, question, reveal };
    }
    case "decision": {
      const [context, instruction] = [mapOptional(screen.context, ask), ask(screen.instruction)];

      const options = screen.options.map((option) => ({
        ...option,
        consequence: {
          ...option.consequence,
          text: (option.isSound ? answer : feedback)(option.consequence.text),
        },
        text: optionLabel(option.isSound)(option.text),
      }));

      return { ...screen, context, instruction, options };
    }
    case "wayBack":
      return { ...screen, instruction: ask(screen.instruction) };
    case "hookText":
      return { ...screen, text: prose(screen.text) };
    case "explanation": {
      const title = label(screen.title);
      const everydayExample = mapOptional(screen.everydayExample, prose);
      return { ...screen, everydayExample, text: prose(screen.text), title };
    }
    case "workedExample": {
      const title = label(screen.title);
      const maths = screen.steps.map((step) => mapOptional(step.math, formula));
      const [problem, result] = [prose(screen.problem), prose(screen.result)];

      const steps = screen.steps.map((step, index) => ({
        math: maths[index] ?? step.math,
        text: prose(step.text),
      }));

      return { ...screen, problem, result, steps, title };
    }
    case "check": {
      const [context, question] = [mapOptional(screen.context, ask), ask(screen.question)];
      const reasons = screen.options.map((option) => reason(option.isCorrect)(option.reason));

      const options = screen.options.map((option, index) => ({
        ...option,
        reason: reasons[index] ?? option.reason,
        text: optionLabel(option.isCorrect)(option.text),
      }));

      return { ...screen, context, options, question };
    }
    case "mathCheck": {
      const [context, question] = [mapOptional(screen.context, prose), prose(screen.question)];
      const correctReason = prose(screen.correctReason);

      const commonMistakes = screen.math.commonMistakes.map((mistake) => ({
        ...mistake,
        reason: feedback(mistake.reason),
      }));

      return {
        ...screen,
        context,
        correctReason,
        math: { ...screen.math, commonMistakes },
        question,
      };
    }
    case "typedAnswer": {
      const [context, question] = [mapOptional(screen.context, ask), ask(screen.question)];
      return { ...screen, context, question, sampleAnswer: answer(screen.sampleAnswer) };
    }
    case "activity":
      return { ...screen, content: mapActivityProse({ content: screen.content, ...rewrites }) };
    default:
      throw new Error("Unknown written screen kind.");
  }
}

export function getScreenTexts(screen: WrittenScreen): ScreenText[] {
  const texts: ScreenText[] = [];

  mapScreenTexts(screen, (entry) => {
    texts.push(entry);
    return entry.text;
  });

  return texts;
}
