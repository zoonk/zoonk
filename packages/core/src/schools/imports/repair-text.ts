const MANGLED = /[ÂÃÄÅ][\u0080-\u00BF€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/u;
const FIRST_SPECIAL = 0x80;
const LAST_SPECIAL = 0x9f;

/** Windows-1252's own characters, whose code points aren't their bytes. */
const BYTES = new Map(
  Array.from({ length: LAST_SPECIAL - FIRST_SPECIAL + 1 }, (_, index) => {
    const byte = FIRST_SPECIAL + index;
    return [new TextDecoder("windows-1252").decode(new Uint8Array([byte])), byte] as const;
  }),
);

/** "JosÃ©" is "José" opened by Excel in the wrong alphabet. */
function repairAccents(text: string): string {
  if (!MANGLED.test(text)) {
    return text;
  }

  const bytes = Array.from(text, (letter) => BYTES.get(letter) ?? letter.codePointAt(0) ?? 0);

  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bytes));
    // oxlint-disable-next-line zoonk/no-silent-catch -- Text that isn't mangled that way is right as it is.
  } catch {
    return text;
  }
}

export function repairText(text: string): string {
  return repairAccents(text)
    .normalize("NFC")
    .replaceAll(/[\u200B-\u200F\u2060\uFEFF]/gu, "")
    .replaceAll(/[^\S\n]+/gu, " ")
    .replaceAll(/ ?\n ?/gu, "\n")
    .trim();
}

/** "Jo?o" and "Jo\uFFFDo": the letter is gone, and only a person knows it. */
export function hasLostLetter(text: string): boolean {
  return /\uFFFD|(?<=\p{L})\?(?=\p{L})/u.test(text);
}
