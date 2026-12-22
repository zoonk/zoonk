import { normalizeString } from "@zoonk/utils/string";

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/u;
const GROUPED_NUMBER = /\d{1,3}(?:[.,\u00A0\u202F' ]\d{3})+(?!\d)/gu;
const DIGITS = /\d+/gu;
const MIN_TELLING_DIGITS = 3;
const MIN_NAME_LENGTH = 3;

/**
 * Every number a text writes, by its digits alone: as it groups them ("12,600") and each run apart,
 * so "48213, 3 days" still holds 48213.
 */
function listNumbers(text: string): string[] {
  const grouped = (text.match(GROUPED_NUMBER) ?? []).map((number) => number.replaceAll(/\D/gu, ""));
  return [...grouped, ...(text.match(DIGITS) ?? [])];
}

function listWords(text: string): Set<string> {
  return new Set(normalizeString(text).split(/[^\p{L}\p{N}]+/u));
}

/**
 * Whether words meant for everyone still carry something only this person wrote: a number from their
 * words or file that the company's own pages don't have ("12,600 visits", an order's), their name,
 * an address. The model is told to leave these out; this is what keeps one it missed from being shared.
 */
export function hasPersonalDetails({
  companyText,
  names,
  personText,
  shared,
}: {
  companyText: string;
  /** The person's own name. */
  names: readonly string[];
  personText: string;
  shared: readonly string[];
}): boolean {
  const text = shared.join("\n");
  const known = new Set(listNumbers(companyText));

  const theirs = new Set(
    listNumbers(personText).filter(
      (number) => number.length >= MIN_TELLING_DIGITS && !known.has(number),
    ),
  );

  const words = listWords(text);

  const isNamed = names
    .flatMap((name) => [...listWords(name)])
    .some((name) => name.length >= MIN_NAME_LENGTH && words.has(name));

  return EMAIL.test(text) || isNamed || listNumbers(text).some((number) => theirs.has(number));
}
