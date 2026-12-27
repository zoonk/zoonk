const SMALL_WORDS = new Set("and at da das de do dos e for in of on the to".split(" "));
/** Initials: no vowel to say, one or two letters, or a number in it. The lists' own ones have vowels. */
const INITIALS =
  /^(?:[ivx]+|[a-z]{1,2}|(?:[a-z]\.)+|[^aeiouy.]{3,}|.*\d.*|e{2,}[a-z]{0,3}|ccaa|ced|cede|cef|cei|cem|cepi|cemei|ceeja|ciep|cmei|eieef|eeef|eeem|eefm|eei|emef|emei|emeb|emeief|emeif|ueb|umei|apae|sesi|senai|sesc|ies|isd|ymca)$/iu;

const SHORT_NAMES = new Set("al dr el fr la le mr mt no sr sra st ste".split(" "));

/** Most of these lists shout. "MT. PILGRIM CHRISTIAN ACADEMY" and "ESCOLA MUNICIPAL DO RIO" are read out loud. */
export function quietName(text: string): string {
  const clean = text.replaceAll(/\s+/gu, " ").trim();

  if (clean !== clean.toUpperCase()) {
    return clean;
  }

  return clean
    .split(" ")
    .map((word, index) => {
      const small = word.toLowerCase();

      if (index > 0 && SMALL_WORDS.has(small)) {
        return small;
      }

      return INITIALS.test(word) && !SHORT_NAMES.has(small)
        ? word
        : small.replaceAll(/(?<=^|[-('"/.])\p{L}/gu, (letter) => letter.toUpperCase());
    })
    .join(" ");
}
