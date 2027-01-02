import { type ExamPayFinding } from "@zoonk/ai/tasks/research/find-exam-pay";
import { CURRENCY_MARKS, CURRENCY_WORDS } from "@zoonk/utils/money-marks";
import { parseWrittenNumber } from "../sources/written-numbers";
import { type ExamPay, examPaySchema } from "./exam-pay-contract";
import { type Span, findQuotedLines } from "./passage-check";
import { normalizeText } from "./passage-text";

/** Official notices of India write "Rs.", which no currency list has. */
const NOTICE_MARKS: ReadonlyMap<string, string> = new Map([["Rs", "INR"]]);

const AMOUNT = /\d{1,3}(?: \d{3})+(?:[.,]\d+)?(?!\d)|\d(?:[\d.,']*\d)?/gu;

/** A code only a notice writes, such as "RMB", is no currency an app can show an amount in. */
const CURRENCIES: ReadonlySet<string> = new Set(Intl.supportedValuesOf("currency"));

/** The quote's parts: the cells it skips, and the ones a table's text splits, aren't the page's words. */
const PART_MARK = /\.{3}|\|/u;

function listMarks({ currency, language }: { currency: string; language: string }): string[] {
  const symbols = [language, "en"].flatMap((locale) =>
    (["symbol", "narrowSymbol"] as const).flatMap((currencyDisplay) =>
      new Intl.NumberFormat(locale, { currency, currencyDisplay, style: "currency" })
        .formatToParts(0)
        .flatMap((part) => (part.type === "currency" ? [part.value] : [])),
    ),
  );

  const named = [...CURRENCY_MARKS, ...CURRENCY_WORDS, ...NOTICE_MARKS].flatMap(([mark, code]) =>
    code === currency ? [mark] : [],
  );

  return [...new Set([currency, ...symbols, ...named].map((mark) => normalizeText(mark)))];
}

function listAmounts(text: string) {
  return [...text.matchAll(AMOUNT)].map(({ 0: written, index }) => ({
    end: index + written.length,
    start: index,
    value: parseWrittenNumber(written.replaceAll(" ", "")),
  }));
}

/**
 * Read from the page's own line, since a quote's ends can cut a number ("25" of "25 000") or its
 * currency ("$" of "R$").
 */
function statesMoney({
  amount,
  marks,
  quoted: { end, line, start },
}: {
  amount: number;
  marks: readonly string[];
  quoted: Span & { line: string };
}): boolean {
  const mark = marks.map((item) => RegExp.escape(item)).join("|");
  const before = new RegExp(String.raw`(?<![\p{L}\p{Sc}])(?:${mark})[\s.]*$`, "u");
  const after = new RegExp(String.raw`^\s*(?:${mark})(?![\p{L}\p{Sc}])`, "u");

  return listAmounts(line).some(
    (item) =>
      item.value === amount &&
      item.start < end &&
      item.end > start &&
      (before.test(line.slice(0, item.start)) || after.test(line.slice(item.end))),
  );
}

/** The pay a finding claims, when a document holds its quote and states the amount there in its currency. */
export function checkExamPay({
  finding: { amount, currency, passage, per },
  language,
  texts,
}: {
  finding: Omit<ExamPayFinding, "job">;
  language: string;
  texts: readonly { sourceId: string; text: string | null }[];
}): (ExamPay & { citation: { passage: string; sourceId: string } }) | null {
  const pay = examPaySchema.safeParse({ amount, currency, per }).data;

  if (!pay || !CURRENCIES.has(currency)) {
    return null;
  }

  const marks = listMarks({ currency, language });

  const parts = normalizeText(passage)
    .split(PART_MARK)
    .map((part) => part.trim());

  const source = texts.find(({ text }) => {
    const page = normalizeText(text ?? "");

    return (
      parts.every((part) => page.includes(part)) &&
      findQuotedLines({ passage, text: text ?? "" }).some((quoted) =>
        statesMoney({ amount, marks, quoted }),
      )
    );
  });

  return source ? { ...pay, citation: { passage, sourceId: source.sourceId } } : null;
}
