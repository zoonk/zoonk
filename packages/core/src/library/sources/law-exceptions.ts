import { toArticleNumber } from "./law-articles";

const EXCEPTION_WORDS = [
  "ressalvad[oa]s?",
  "salvo",
  "exceto",
  "excetuad[oa]s?",
  "à exceção",
  "excepto",
  "sin perjuicio",
  "a excepción",
  "except",
  "subject to",
  "notwithstanding",
  "unless",
  "sauf",
  "sous réserve",
  "à l'exception",
  "fatt[oi] salv[oi]",
  "ad eccezione",
  "vorbehaltlich",
  "abweichend",
  "unbeschadet",
].join("|");

const ARTICLE_WORD = String.raw`(?:art(?:igos?|[ií]culos?|icles?|icol[oi]|ikeln?|s?\.)|sections?)`;

/** "§ 107.39": a bare "§ 2º" is a paragraph of an article. */
const SECTION_SIGN = String.raw`§§?(?=\s*\d+\.\d)`;

const NUMBER = String.raw`\d+(?:\.\d+)*[º°ª]?(?:-?[A-Z]{1,2}\b)?`;

/** "ressalvado o disposto no artigo 39", "except as provided in sections 12 and 14". */
const EXCEPTION = new RegExp(
  String.raw`\b(?:${EXCEPTION_WORDS})\b[^.;:\n]{0,80}?(?:${ARTICLE_WORD}|${SECTION_SIGN})\s*(?<numbers>${NUMBER}(?:\s*(?:,|e|y|and|ou|o|or|et|und|oder)\s+${NUMBER})*)(?<after>[^.;\n]{0,60})`,
  "giu",
);

/** "no artigo 37 da Constituição" is another law's article. */
const OTHER_LAW =
  /^[^,;]{0,30}?(?:\bd[ao]|\bde la|\bdel|\bdes|\bof the|\bdu|\bdella)\s+(?:constitui|constituci|constitut|costituz|lei\b|ley\b|loi\b|legge|c[óo]dig|codice|decret|real decreto|consolida|resolu|estatuto|[\w ]+ (?:act|code)\b)/iu;

/**
 * The numbers of the articles of the same law that hold an exception this text names: read without
 * them, it states a rule its own law takes back elsewhere.
 */
export function listExceptionArticles(text: string): string[] {
  const numbers = [...text.matchAll(EXCEPTION)].flatMap(({ groups }) =>
    OTHER_LAW.test(groups?.after ?? "")
      ? []
      : [...(groups?.numbers ?? "").matchAll(new RegExp(NUMBER, "gu"))].flatMap(
          ([number]) => toArticleNumber(number) ?? [],
        ),
  );

  return [...new Set(numbers)];
}
