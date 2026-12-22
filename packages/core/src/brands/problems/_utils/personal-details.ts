import { normalizeString } from "@zoonk/utils/string";

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/u;
const NUMBER = /\d(?:[\d.,\u00A0\u202F' ]*\d)?/gu;
const MIN_TELLING_DIGITS = 3;
const MIN_NAME_LENGTH = 3;

/** Every number a text writes, by its digits alone, however it groups them. */
function listNumbers(text: string): string[] {
  return (text.match(NUMBER) ?? []).map((number) => number.replaceAll(/\D/gu, ""));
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
