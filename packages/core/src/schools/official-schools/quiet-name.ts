const SMALL_WORDS = new Set(
  "and ao aos at com da das de do dos e em for in junto na nas nos of on the to à às".split(" "),
);

/** Initials that somebody could read as a word, so only a list tells them apart. */
const SAID_BY_LETTER =
  "abc apae caee caic ced cede cef cei ceic ceim ceja cem cemei cepi ceti ceu ccaa ceeja ciep cme cmeb cmef cmei daep ebm eci ecit eeb eeep eef eeef eeem eem eefm eefti eei eeief eeif eemti eetepa eief eieef eja emeb emef emei emeief emeif emti epg etec eti iei iema ies isd jjaep kipp nei neim pem sda senac senai sesc sesi steam stem ueb uef uei uem umc umef umei usa ymca";

/** Initials: no vowel to say, one or two letters, or a number in it. The ones with vowels are listed. */
const INITIALS = new RegExp(
  `^(?:[ivx]+|[a-z]{1,2}|(?:[a-z]\\.)+|[^aeiouy.]{3,}|.*\\d.*|${SAID_BY_LETTER.split(" ").join("|")})$`,
  "iu",
);

const WORDS = new Set(
  "al an as blvd by de di dr du ed el eu fe fr jr la le lt mc mr mrs mt my no or os se so sr sra st ste sts um up vo".split(
    " ",
  ),
);

/** "1ST" and "2ND", which look like initials with a number. */
const ORDINAL = /^\d+(?:st|nd|rd|th)$/iu;

function quietWord(word: string, isFirst: boolean): string {
  const small = word.toLowerCase();

  if (ORDINAL.test(word) || (!isFirst && SMALL_WORDS.has(small))) {
    return small;
  }

  return INITIALS.test(word) && !WORDS.has(small.replaceAll(/[.,]/gu, ""))
    ? word
    : small
        .replaceAll(/(?<=^|[("&.]|^\p{L}?['’])\p{L}/gu, (letter) => letter.toUpperCase())
        .replace(/^Mc\p{L}(?=\p{L}{2})/u, (start) => `Mc${start.slice(2).toUpperCase()}`);
}

/** Most of these lists shout. "MT. PILGRIM CHRISTIAN ACADEMY" and "ESCOLA MUNICIPAL DO RIO" are read out loud. */
export function quietName(text: string): string {
  const clean = text.replaceAll(/\s+/gu, " ").trim();

  return clean === clean.toUpperCase() || clean === clean.toLowerCase()
    ? clean.replaceAll(/[^\s/-]+/gu, (word, at: number) => quietWord(word, at === 0))
    : clean;
}
