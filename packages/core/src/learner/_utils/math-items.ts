import { type Item } from "@zoonk/db";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { MAX_FRACTION_DIGITS } from "@zoonk/utils/localized-number";
import { formatMathAnswer, getUnitPosition } from "@zoonk/utils/math-answer";
import { hashSeed, seededRandom } from "@zoonk/utils/seeded-random";
import { z } from "zod";
import { answerDigits, fillMathStep } from "../../library/items/_utils/math-values";
import { readStoredItem } from "../../library/items/_utils/read-stored-item";
import { type ParsedItemContent } from "../../library/items/item-content";
import { type MathVersion, checkMathAnswer, withNewNumbers } from "../../library/items/item-math";
import { type RecordedMistakeSnapshot as MistakeSnapshot } from "../../mistakes/mistake-snapshot";

type MathContent = Extract<ParsedItemContent, { format: "numeric" }>["content"];

export type MathItem = Pick<Item, "id" | "language" | "skillId"> & {
  content: MathContent;
  format: "numeric";
};

type BankItem = Pick<Item, "content" | "format" | "id" | "language" | "skillId">;

/** Returns null for nonnumeric or invalid content. */
export function parseMathItem(item: BankItem): MathItem | null {
  if (item.format !== "numeric") {
    return null;
  }

  const parsed = readStoredItem({ format: item.format, item });

  return parsed?.format === "numeric"
    ? { ...parsed, id: item.id, language: item.language, skillId: item.skillId }
    : null;
}

/** Reuse the same seed when showing and grading a serving. */
export function serveMath({ item, seed }: { item: MathItem; seed: string }): MathVersion {
  return withNewNumbers({
    ...item.content,
    language: item.language,
    random: seededRandom(hashSeed(seed)),
  });
}

function toUnitView({ language, unit }: { language: string; unit: string | null }) {
  return unit ? { position: getUnitPosition({ language, unit }), symbol: unit } : null;
}

/** Omits the answer. */
export function toMathQuestionView({ item, version }: { item: MathItem; version: MathVersion }) {
  return {
    context: version.context,
    entry: { ...item.content.entry, locale: getFormattingLocale(item.language) },
    format: item.format,
    image: null,
    itemId: item.id,
    options: null,
    question: version.question,
    skillId: item.skillId,
    unit: toUnitView({ language: item.language, unit: item.content.math.unit }),
    visual: null,
  };
}

/** version must be the serving the learner saw; the attempt preserves its numbers. */
export function gradeMathAnswer({
  answer,
  item,
  version,
}: {
  answer: number | null;
  item: MathItem;
  version: MathVersion;
}) {
  const graded =
    answer === null
      ? { isCorrect: false, mistake: null }
      : checkMathAnswer({
          answer,
          entry: item.content.entry,
          math: item.content.math,
          otherSolutions: item.content.otherSolutions,
          values: version.values,
        });

  const explanation = graded.mistake
    ? fillMathStep({
        language: item.language,
        step: { expression: graded.mistake.expression, text: graded.mistake.reason },
        unit: item.content.math.unit,
        values: version.values,
      })
    : null;

  const formattedAnswer = formatMathAnswer({
    language: item.language,
    maximumFractionDigits: answerDigits(version.answer, item.content.entry),
    unit: item.content.math.unit,
    value: version.answer,
  });

  const snapshot: MistakeSnapshot = {
    answer:
      answer === null
        ? null
        : formatMathAnswer({
            language: item.language,
            maximumFractionDigits: MAX_FRACTION_DIGITS,
            unit: item.content.math.unit,
            value: answer,
          }),
    correctAnswer: formattedAnswer,
    explanation: [explanation, ...version.steps].filter(Boolean).join(" "),
    format: item.format,
    misconception: graded.mistake?.misconception ?? null,
    question: [version.context, version.question].filter(Boolean).join(" "),
    replay: { item, kind: "item", math: version },
  };

  return {
    correctAnswer: { number: version.answer },
    explanation,
    formattedAnswer,
    isCorrect: graded.isCorrect,
    recorded: { number: answer, values: version.values },
    snapshot,
    workedSteps: version.steps,
  };
}

const recordedMathSchema = z.object({
  number: z.number().nullable(),
  values: z.record(z.string(), z.number()),
});

/** Returns null for invalid stored answers. */
export function readRecordedMath(answer: unknown): z.infer<typeof recordedMathSchema> | null {
  const parsed = recordedMathSchema.safeParse(answer);
  return parsed.success ? parsed.data : null;
}
