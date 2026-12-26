import { isDeepStrictEqual } from "node:util";
import { getNumberFormatter } from "@zoonk/utils/localized-number";
import { formatMoney, splitMoneyUnit, withUnit } from "@zoonk/utils/math-answer";
import { CURRENCY_MARKS } from "@zoonk/utils/money-marks";
import { getStepQuestion } from "../lesson-player/_utils/step-question";
import { getStepSampleAnswer } from "../lesson-player/_utils/step-sample-answer";
import { gradeMistakeItem, toMistakeQuestion } from "./mistake-item";
import { type MistakeReplay } from "./mistake-replay";
import { type MistakeSnapshot, readMistakeSnapshot } from "./mistake-snapshot";

type ItemReplay = Extract<MistakeReplay, { kind: "item" }>;

function normalizeText(text: string | null | undefined): string {
  return (text ?? "").replaceAll(/\s+/gu, " ").trim();
}

function sameText(left: string | null | undefined, right: string | null | undefined): boolean {
  return normalizeText(left) === normalizeText(right);
}

/**
 * What a text says whichever way its money was written when it was saved: "USD 12.5" and "$12.50",
 * or "102 ₺" and "₺102".
 */
function withoutMoneySigns(text: string, unit: string | null): string {
  const currency = splitMoneyUnit(unit)?.currency;

  if (!currency) {
    return text;
  }

  const code = CURRENCY_MARKS.get(currency) ?? currency;
  const country = code.slice(0, 2);

  const sign = new RegExp(
    String.raw`(?:${country})?\p{Sc}(?:${country})?|${RegExp.escape(currency)}|${code}`,
    "gu",
  );

  return text
    .replaceAll(sign, "")
    .replaceAll(/\s+/gu, "")
    .replaceAll(/(?<tenth>[.,]\d)0(?!\d)/gu, "$<tenth>");
}

function getUnit({ item }: ItemReplay): string | null {
  return item.format === "numeric" ? item.content.math.unit : null;
}

function answerParts(text: string): string[] {
  return text
    .split(";")
    .map((part) => normalizeText(part))
    .toSorted();
}

/** Several right options are joined in the order their showing laid them out, so compare them as a set. */
function sameAnswers(left: string, right: string | null | undefined): boolean {
  return isDeepStrictEqual(answerParts(left), answerParts(right ?? ""));
}

function sameStimulus({
  saved,
  shown,
  unit,
}: {
  saved: MistakeSnapshot;
  shown: Pick<MistakeSnapshot, "context" | "image" | "set" | "visual">;
  unit: string | null;
}): boolean {
  const fields = ["image", "set", "visual"] as const;

  const sameContext =
    saved.context && shown.context
      ? withoutMoneySigns(saved.context, unit) === withoutMoneySigns(shown.context, unit)
      : saved.context === undefined || saved.context === shown.context;

  return (
    sameContext &&
    fields.every((name) => saved[name] === undefined || isDeepStrictEqual(saved[name], shown[name]))
  );
}

function matchesItemSource({
  replay,
  saved,
}: {
  replay: ItemReplay;
  saved: MistakeSnapshot;
}): boolean {
  const showing = replay.item.id;
  const { snapshot } = gradeMistakeItem({ answer: { dontKnow: true }, replay, showing });
  const unit = getUnit(replay);
  const plain = (text: string | null | undefined) => withoutMoneySigns(text ?? "", unit);

  if (!saved.question || !sameText(plain(saved.question), plain(snapshot.question))) {
    return false;
  }

  if (
    saved.correctAnswer &&
    !sameAnswers(plain(saved.correctAnswer), plain(snapshot.correctAnswer))
  ) {
    return false;
  }

  return sameStimulus({ saved, shown: toMistakeQuestion({ replay, showing }), unit });
}

const LEGACY_PLACES = 4;
const CENT = 0.01;

function legacyAnswer({
  language,
  unit,
  value,
}: {
  language: string;
  unit: string | null;
  value: number;
}) {
  const money = splitMoneyUnit(unit);

  if (money && !money.rest) {
    return formatMoney({
      currency: money.currency,
      locale: language,
      maximumFractionDigits: 2,
      value,
    });
  }

  const magnitude = Math.abs(value);

  const options =
    magnitude > 0 && magnitude < CENT
      ? { maximumSignificantDigits: 2 }
      : { maximumFractionDigits: 2 };

  return withUnit(getNumberFormatter(language, options).format(value), unit);
}

/** Only the original attempt can disambiguate draws that rounded to the same saved text. */
export function matchesRecordedMathSource({
  replay,
  snapshot,
}: {
  replay: ItemReplay;
  snapshot: unknown;
}): boolean {
  const saved = readMistakeSnapshot(snapshot);
  const { item, math } = replay;

  if (!saved.question || !math || item.format !== "numeric") {
    return false;
  }

  if (matchesItemSource({ replay, saved })) {
    return true;
  }

  const { content, language } = item;

  const formatter = getNumberFormatter(language, {
    maximumFractionDigits: LEGACY_PLACES,
    useGrouping: "min2",
  });

  const fill = (text: string) =>
    Object.entries(math.values).reduce(
      (result, [name, value]) => result.replaceAll(`{${name}}`, formatter.format(value)),
      text,
    );

  const context = content.context ? fill(content.context) : null;
  const question = fill(content.question);

  const prompt =
    saved.context === undefined ? [context, question].filter(Boolean).join(" ") : question;

  const { unit } = content.math;
  const correct = legacyAnswer({ language, unit, value: math.answer });
  const plain = (text: string) => withoutMoneySigns(text, unit);

  return (
    sameText(plain(saved.question), plain(prompt)) &&
    (!saved.correctAnswer || sameText(plain(saved.correctAnswer), plain(correct))) &&
    sameStimulus({
      saved,
      shown: { ...toMistakeQuestion({ replay, showing: item.id }), context },
      unit,
    })
  );
}

/** A legacy source is usable only while the preserved question and known stimulus still match. */
export function matchesMistakeSource({
  replay,
  snapshot,
}: {
  replay: MistakeReplay;
  snapshot: unknown;
}): boolean {
  const saved = readMistakeSnapshot(snapshot);

  if (replay.kind === "item") {
    return matchesItemSource({ replay, saved });
  }

  if (!saved.question || !sameText(saved.question, getStepQuestion(replay.lesson.step))) {
    return false;
  }

  const step = replay.lesson.step;
  const content = "content" in step ? step.content : step.exercise.content;

  const context =
    "context" in content && typeof content.context === "string" ? content.context : null;

  const visual = "visual" in content ? content.visual : null;
  const image = "image" in step ? step.image : null;

  if (saved.context !== undefined && !sameText(saved.context, context)) {
    return false;
  }

  if (saved.visual !== undefined && !isDeepStrictEqual(saved.visual, visual)) {
    return false;
  }

  if (saved.image && saved.image.url !== image?.url) {
    return false;
  }

  const sample = getStepSampleAnswer(step, saved.format);

  return (
    step.kind === "typedAnswer" ||
    !saved.correctAnswer ||
    !sample ||
    sameText(saved.correctAnswer, sample)
  );
}
