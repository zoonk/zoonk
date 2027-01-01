import { getNumberFormatter } from "@zoonk/utils/localized-number";
import { moneySignGap } from "@zoonk/utils/math-answer";

const NBSP = " ";
const WORD_JOINER = "\u2060";

/**
 * Five digits or more without grouping ("350000"), not part of a decimal, code, date or word, and
 * not starting with 0 (a postal code or an ID).
 */
const LONG_NUMBER = /(?<![\d.,\p{L}/-])[1-9]\d{4,}(?![\d\p{L}/-]|[.,]\d)/gu;

/** A postal code's label right before it ("ZIP 94103", "PLZ 10115"), or a city's state code ("San Francisco, CA 94103"). */
const POSTAL_LABEL =
  /\b(?:zip(?: code)?|postal code|postcode|plz|postleitzahl|cep|cp|code postal|código postal):?\s$/iu;

const STATE_CODE = /,\s\p{Lu}{2},?\s$/u;

function isPostalCode(before: string): boolean {
  return POSTAL_LABEL.test(before) || STATE_CODE.test(before);
}

const DIGIT_GROUPS = /\b[1-9]\d{0,2}(?: \d{3})+\b/gu;
const NUMBER_THEN_WORD = /(?<=\d)[ \t]+(?=[\p{L}\p{Sc}%°])/gu;
/** "log₂ 8" and "= −50" read as one thing each. A line may break before the "=", never after it. */
const SHORT_MATH_GAP =
  /(?<=[₀-₉])[ \t]+(?=[\d(−-])|(?<=[=≈])[ \t]+(?=[−-]?(?:\p{Lu}{0,2}\p{Sc}[ \u00A0]?)?\d)/gu;

/** "200", "25 %", "20 €", "50円" or "5x". */
const NUMBER = String.raw`\d[\d\p{No}⁻.,/%]*(?:\p{L}(?!\p{L})\p{No}*)?(?:\u00A0[%\p{Sc}])?\)*`;

/** Numbers and the operations between them: "150 − 200", "80 × R$ 20", "20 € − 5 €", "(3 + 4) ÷ 2". */
const CALCULATION = new RegExp(
  String.raw`${NUMBER}(?:[ \u00A0][−–+×÷·:/-] [(−%-]*(?:\p{Lu}{0,2}\p{Sc}[ \u00A0]?)?${NUMBER})*`,
  "gu",
);

/** A line can break after a hyphen or an en dash even before a no-break space. */
const DASH_BEFORE_GAP = /[–-](?=\u00A0)/gu;

/** A longer calculation breaks at its operations: whole, large text could make it wider than a phone. */
const LONGEST_WHOLE_CALCULATION = 20;

function keepCalculationWhole(calculation: string): string {
  return calculation.length > LONGEST_WHOLE_CALCULATION
    ? calculation
    : calculation.replaceAll(" ", NBSP).replaceAll(DASH_BEFORE_GAP, `$&${WORD_JOINER}`);
}

const NUMBER_AT_END = /(?<=\d)[ \t]+$/u;
const LEADING_SPACE = /^[ \t]+/u;
const ENDS_WITH_DIGIT = /\d$/u;
const STARTS_WITH_WORD = /^[\p{L}%°]/u;

const CURRENCY_THEN_NUMBER = /(?<sign>\p{Lu}{0,2}\p{Sc})[  ](?=\d)/gu;

/**
 * Only money, written the way the learner's money format writes it: a question's own text keeps its
 * other digits (a code in a table, an ID, a count it asks about) as written.
 */
function typesetMoney({ locale, text }: { locale: string; text: string }): string {
  return text.replaceAll(
    CURRENCY_THEN_NUMBER,
    (_money, sign: string) => `${sign}${moneySignGap({ language: locale, sign }) ?? NBSP}`,
  );
}

type Segment = { kind: string; text: string };

const KEPT_AS_WRITTEN = new Set(["code", "displayMath", "math"]);

/** A sign that ends a segment, apart from an amount the next segment starts ("R$ **80**"). */
const SIGN_AT_END = /(?<sign>\p{Lu}{0,2}\p{Sc})[  ]$/u;

const STARTS_WITH_DIGIT = /^\d/u;
const EQUALS_AT_END = /(?<=[=≈])[ \t]+$/u;
const STARTS_WITH_AMOUNT = /^[−-]?(?:\p{Lu}{0,2}\p{Sc}[ \u00A0]?)?\d/u;

/**
 * Prose segments set by `typeset`, math and code as written, and a money sign kept with the amount
 * the next prose segment starts with, as money in one segment is.
 */
export function typesetProse<T extends Segment>({
  locale,
  segments,
  typeset,
}: {
  locale: string;
  segments: readonly T[];
  typeset: (text: string) => string;
}): T[] {
  const isProse = (segment: T | undefined) => segment && !KEPT_AS_WRITTEN.has(segment.kind);

  return segments.map((segment, index) => {
    if (!isProse(segment)) {
      return segment;
    }

    const previous = segments[index - 1];
    const next = segments[index + 1];
    const text = typeset(segment.text);

    const joinsPrevious =
      previous &&
      isProse(previous) &&
      ENDS_WITH_DIGIT.test(previous.text) &&
      STARTS_WITH_WORD.test(text.trimStart());

    const joined = joinsPrevious ? text.replace(LEADING_SPACE, NBSP) : text;

    if (!next || !isProse(next)) {
      return { ...segment, text: joined };
    }

    const withWord = STARTS_WITH_WORD.test(next.text)
      ? joined.replace(NUMBER_AT_END, NBSP)
      : joined;

    const withNumber = STARTS_WITH_AMOUNT.test(next.text)
      ? withWord.replace(EQUALS_AT_END, NBSP)
      : withWord;

    return {
      ...segment,
      text: STARTS_WITH_DIGIT.test(next.text)
        ? withNumber.replace(
            SIGN_AT_END,
            (_money, sign: string) => `${sign}${moneySignGap({ language: locale, sign }) ?? NBSP}`,
          )
        : withNumber,
    };
  });
}

export function typesetNumbers({
  group = true,
  locale,
  text,
}: {
  group?: boolean;
  locale: string;
  text: string;
}): string {
  const grouped = text.replaceAll(DIGIT_GROUPS, (value) => value.replaceAll(" ", NBSP));

  const together = grouped
    .replaceAll(NUMBER_THEN_WORD, NBSP)
    .replaceAll(SHORT_MATH_GAP, NBSP)
    .replaceAll(CALCULATION, keepCalculationWhole);

  if (!group) {
    return typesetMoney({ locale, text: together });
  }

  const grouping = getNumberFormatter(locale, { useGrouping: true });

  return typesetMoney({
    locale,
    text: together.replaceAll(LONG_NUMBER, (digits: string, offset: number) =>
      isPostalCode(together.slice(0, offset)) ? digits : grouping.format(Number(digits)),
    ),
  });
}
