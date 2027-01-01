import { type ExamPayFinding } from "@zoonk/ai/tasks/research/find-exam-pay";
import { CURRENCY_MARKS, CURRENCY_WORDS } from "@zoonk/utils/money-marks";
import { parseWrittenNumber } from "../sources/written-numbers";
import { type ExamPay, examPaySchema } from "./exam-pay-contract";
import { findQuotedText, normalizeText } from "./passage-check";

/** Official notices of India write "Rs.", which no currency list has. */
const NOTICE_MARKS: ReadonlyMap<string, string> = new Map([["Rs", "INR"]]);

const AMOUNT = /\d{1,3}(?: \d{3})+(?:[.,]\d+)?(?!\d)|\d(?:[\d.,']*\d)?/gu;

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

/** "$" inside "R$" is another currency's mark, so a mark stands on its own beside the amount. */
function statesMoney({
  amount,
  marks,
  text,
}: {
  amount: number;
  marks: readonly string[];
  text: string;
}): boolean {
  const mark = marks.map((item) => RegExp.escape(item)).join("|");
  const before = new RegExp(String.raw`(?<![\p{L}\p{Sc}])(?:${mark})[\s.]*$`, "u");
  const after = new RegExp(String.raw`^\s*(?:${mark})(?![\p{L}\p{Sc}])`, "u");

  return listAmounts(text).some(
    ({ end, start, value }) =>
      value === amount && (before.test(text.slice(0, start)) || after.test(text.slice(end))),
  );
}

/** The pay a finding claims, when the notice holds its quote and the quote the amount in its currency. */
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
  const quote = normalizeText(passage);

  if (!pay || !statesMoney({ amount, marks: listMarks({ currency, language }), text: quote })) {
    return null;
  }

  const parts = quote.split(PART_MARK).map((part) => part.trim());

  const source = texts.find(({ text }) => {
    const page = normalizeText(text ?? "");

    return (
      parts.every((part) => page.includes(part)) &&
      findQuotedText({ passage, text: text ?? "" }).some((written) =>
        listAmounts(written).some(({ value }) => value === amount),
      )
    );
  });

  return source ? { ...pay, citation: { passage, sourceId: source.sourceId } } : null;
}
