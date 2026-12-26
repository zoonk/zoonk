import { normalizeString } from "@zoonk/utils/string";
import { type LawCard } from "../../requirements/requirement-contract";
import { CONDUCT_PHRASES } from "./conduct-phrases";
import { SAFETY_PHRASES } from "./safety-phrases";
import { says } from "./says";
import { TRADE_PHRASES } from "./trade-phrases";

type Subject = LawCard["subject"];

/** Letters `normalizeString` keeps, since no accent comes off them. */
const PLAIN: ReadonlyMap<string, string> = new Map([
  ["ß", "ss"],
  ["æ", "ae"],
  ["ł", "l"],
  ["œ", "oe"],
]);

export function toPlainWords(text: string): string {
  return normalizeString(text)
    .replaceAll(/[ßæłœ]/gu, (letter) => PLAIN.get(letter) ?? letter)
    .replaceAll("’", "'");
}

/**
 * How people say what each law's course is about, in every language one of its cards is written in, English
 * included. A phrase is here when it's about that course wherever it shows up. What a course may only touch, such as
 * "safety" alone, isn't.
 */
const LAW_PHRASES = [...TRADE_PHRASES, ...CONDUCT_PHRASES, ...SAFETY_PHRASES];

/**
 * Words that name the company's own way, rule or product. Then nothing ready teaches it, and somebody has to read the
 * whole sentence. "Our bakery" and "new employees" are only who it's for.
 */
const THEIR_OWN = says(
  String.raw`(?:our|noss[oa]s?|nuestr[oa]s?|unser\w*|notre|nostr[oaie]|nasz\w*)(?! (?:bak|bar|cafe|clinic|compan|cozinh|cuisine|cucina|empres|entreprise|equip|escritori|firm|funcionari|gente|kitchen|kuche|loja|mitarbeiter|negozio|office|padari|people|personal|pessoal|pracowni|restaura|risto|shop|staff|store|team|tienda|time|warehouse))`,
  String.raw`(?:new|nov[oa]s?|nuev[oa]s?|neue\w*|nouve\w*|nuov[oaie]|now[aey]\w*)(?! (?:assunt|colaborador|collaborat|contratad|dipendent|emplead|employ|funcionari|hire|jersey|mitarbeiter|people|pessoa|pracowni|salarie|staff|starter|team|york))`,
  String.raw`polic(?:y|ies)|politicas?|procedures?|procedimentos?|procedimientos?|richtlinien?|politiques?|procedur[ae]|polityk\w*`,
);

export function isTheirOwn(words: string): boolean {
  return THEIR_OWN.test(toPlainWords(words));
}

/** Most sure first. None when no words here say it. `isSure` is for a page that opens the first by itself. */
export function listLawSubjects(words: string, { isSure = false } = {}): Subject[] {
  const plain = toPlainWords(words);

  return LAW_PHRASES.flatMap(([subject, said, alone]) =>
    said.some((phrase) => phrase.test(plain)) || (!isSure && alone?.test(plain)) ? [subject] : [],
  );
}
