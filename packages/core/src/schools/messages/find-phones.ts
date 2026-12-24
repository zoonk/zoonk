/**
 * Whose words they are, which decides when a number is a phone. In a `message` between a school and a family
 * almost any long number is one. In a student's `text` it's more often a year, a distance or a sum, so only what
 * can't be anything else is. In a lesson's `answer` the number usually is the answer.
 */
export type WordsOf = "answer" | "message" | "text";

const LONG_NUMBER = /\+?\d[\d\s().-]{6,}\d/gu;

/** A plus after a number is a sum. */
const WITH_PLUS = String.raw`(?<!\d\s?|\)\s?|\p{L})\+\d{1,3}(?:[\s.-]?\(?\d{1,5}\)?){2,5}(?!\d)`;
const WITH_AREA = String.raw`(?<![\d)\p{L}])\(\d{2,4}\)\s?\d{3,5}[\s.-]?\d{4}(?!\d)`;

/** No plus: solid, or in the groups people read a phone out in. Never a space around a dash, which is a minus. */
const GROUPED = [
  String.raw`\d{9,15}`,
  String.raw`(?:\d{1,3}\s)?\d{2,5}(?:-\d{1,5}){1,5}`,
  String.raw`\d{1,4}(?:\.\d{2,4}){2,4}`,
  String.raw`0\d{1,4}(?:\s\d{2,4}){1,4}`,
  String.raw`(?:\d{1,3}\s){0,2}\d{3,5}\s\d{4}`,
];

/** Not cut out of a longer number, a decimal or a sum. */
const BEFORE = String.raw`(?<!\d[.,]?\s?|[+*/×÷=^]\s?|\d\s?-\s?|[.,-])`;
const AFTER = String.raw`(?![.,]?\d|\s\d|\s?[+*/×÷=%^]|\s-\s\d)`;

const ONLY_A_PHONE = {
  answer: new RegExp(`${WITH_PLUS}|${WITH_AREA}`, "gu"),
  text: new RegExp(`${WITH_PLUS}|${WITH_AREA}|${BEFORE}(?:${GROUPED.join("|")})${AFTER}`, "gu"),
};

const FEWEST_DIGITS = 9;
const LOCAL_DIGITS = 8;
const FEWEST_WITH_PLUS = 8;

const YEAR = /^(?:1\d|20)\d{2}$/u;
/** 1.000.000 people, and 7 900 000 000. */
const QUANTITY = /^\d{1,3}(?:\.\d{3})+$|000$/u;

function isPhone(found: string): boolean {
  const digits = found.replaceAll(/\D/gu, "");
  const groups = found.split(/[\s.-]+/u);

  if (found.startsWith("+")) {
    return digits.length >= FEWEST_WITH_PLUS;
  }

  if (QUANTITY.test(found) || groups.every((group) => YEAR.test(group))) {
    return false;
  }

  // Eight digits are one only in two halves: 5555-0143, and never the pages 1200-2500 or a date.
  const isInHalves =
    groups.length === 2 && groups.every((group) => /^\d{3}[1-9]$|^\d{2}[1-9]\d$/u.test(group));

  return digits.length >= FEWEST_DIGITS || (digits.length === LOCAL_DIGITS && isInHalves);
}

/** The text with `hide` in place of every phone number in it. */
export function replacePhones({
  hide,
  of,
  text,
}: {
  hide: (phone: string) => string;
  of: WordsOf;
  text: string;
}): string {
  return of === "message"
    ? text.replaceAll(LONG_NUMBER, (phone) => hide(phone))
    : text.replaceAll(ONLY_A_PHONE[of], (found) => (isPhone(found) ? hide(found) : found));
}
