const NO_LETTER = "0000";
const UNKNOWN_LETTER = "FFFD";
const HEX = 16;

/** Pairs of a radical and the letter drawn the same, from Noto Sans CJK, where Unicode's own normalization has none. */
const PAIRS =
  "⺂乛⺃乚⺅亻⺇𠘨⺉刂⺋㔾⺍𭕄⺎兀⺏尣⺐尢⺒巳⺓幺⺔彑⺖忄⺘扌⺙攵⺛旡⺞歺⺟母⺠民⺡氵⺣灬⺦丬⺨犭⺩𤣩⺫罒⺭礻⺮𥫗⺯糹⺰纟⺱罓⺲罒⺹耂⺺肀⺽𦥑⺾艹⻂衤⻃覀⻄西⻅见⻇𧢲⻈讠⻉贝⻊𧾷⻋车⻍辶⻐钅⻑長⻒镸⻓长⻕𨸏⻖阝⻘青⻙韦⻚页⻛风⻜飞⻞𩙿⻟飠⻠饣⻡𩠐⻢马⻥鱼⻦鸟⻧卤⻨麦⻩黄⻪黾⻫斉⻬齐⻭歯⻮齿⻯竜⻰龙⻲亀⻳龟⼾戸";

const LETTERS = new Map(
  Array.from(PAIRS.matchAll(/(?<radical>.)(?<letter>.)/gu), ([, radical = "", letter = ""]) => [
    radical,
    letter,
  ]),
);

/**
 * What a PDF records for a glyph, in hexadecimal, as the letter it is. Joined letters, as in Arabic
 * or Hindi, get their words from the text beside them and a zero as their own, which PDF/UA
 * refuses. A Japanese or Chinese letter drawn like a dictionary's radical is recorded as the
 * radical, which a screen reader says by another name.
 */
export function toRealLetter(recorded: string): string {
  if (recorded === NO_LETTER) {
    return UNKNOWN_LETTER;
  }

  const letter = String.fromCodePoint(Number.parseInt(recorded, HEX));

  return Buffer.from(LETTERS.get(letter) ?? letter.normalize("NFKC"), "utf16le")
    .swap16()
    .toString("hex")
    .toUpperCase();
}
