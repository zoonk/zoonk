const TOPS: Partial<Record<string, number>> = {
  cinco: 5,
  dez: 10,
  dois: 2,
  nove: 9,
  oito: 8,
  onze: 11,
  quatro: 4,
  seis: 6,
  sete: 7,
  três: 3,
  um: 1,
};

const PARTS: Partial<Record<string, number>> = {
  centésimo: 100,
  décimo: 10,
  meio: 2,
  milésimo: 1000,
  nono: 9,
  oitavo: 8,
  quarto: 4,
  quinto: 5,
  sexto: 6,
  sétimo: 7,
  terço: 3,
};

const WRITTEN = new RegExp(
  String.raw`(?<!\p{L})(?<top>${Object.keys(TOPS).join("|")}) +(?<part>${Object.keys(PARTS).join("|")})(?<many>s?)(?!\p{L})`,
  "giu",
);

/** "Um quarto" alone, which is a room as often as a fraction. */
const ROOM = /^um +quarto$/iu;

/** "Um quarto de hora", "um quarto do bolo". */
const OF_SOMETHING = /^ +d(?:e|[ao]s?)(?!\p{L})/iu;

/** "Dois e um quarto", "3 e um quarto", "um inteiro e um quarto". "Uma sala e um quarto" is a home. */
const AFTER_NUMBER = new RegExp(
  String.raw`(?:\d|(?<!\p{L})(?:${Object.keys(TOPS).join("|")}|inteiros?)) +e +$`,
  "iu",
);

const DIGITS = /\d\)?\/\(?\d/u;

/** A fraction written in words, or null for words that only look like one. */
function toDigits({ many, part, top }: { many: string; part: string; top: string }) {
  const [above, below] = [TOPS[top.toLowerCase()], PARTS[part.toLowerCase()]];
  // Said of one it's singular and of more it's plural, so "um quartos" is nobody's fraction.
  return above && below && (above === 1) === (many === "") ? `${above}/${below}` : null;
}

/** Whether something else in the question is a fraction, so "um quarto" beside it is one too. */
function hasAnother(words: string): boolean {
  return (
    DIGITS.test(words) ||
    [...words.matchAll(WRITTEN)].some(
      ([said, top = "", part = "", many = ""]) =>
        !ROOM.test(said) && toDigits({ many, part, top }) !== null,
    )
  );
}

/**
 * "Dois terços" as "2/3", only for mathematics: Brazil's translator signs "um quarto" in words as a bedroom. So
 * it's written as 1/4 only where the question says it's a fraction, and a bedroom's stays in words.
 */
export function writeFractions(words: string): string {
  const isAboutFractions = hasAnother(words);

  return words.replaceAll(
    WRITTEN,
    (said: string, top: string, part: string, many: string, at: number) => {
      const isRoom =
        ROOM.test(said) &&
        !isAboutFractions &&
        !OF_SOMETHING.test(words.slice(at + said.length)) &&
        !AFTER_NUMBER.test(words.slice(0, at));

      return isRoom ? said : (toDigits({ many, part, top }) ?? said);
    },
  );
}
