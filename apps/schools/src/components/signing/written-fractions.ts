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

/**
 * "Dois terços" as "2/3", only for mathematics: Brazil's translator signs "um quarto" as a bedroom. Said of
 * one it's singular and of more it's plural, so "um quartos" is nobody's fraction and stays.
 */
export function writeFractions(words: string): string {
  return words.replaceAll(WRITTEN, (said: string, top: string, part: string, many: string) => {
    const [above, below] = [TOPS[top.toLowerCase()], PARTS[part.toLowerCase()]];
    return above && below && (above === 1) === (many === "") ? `${above}/${below}` : said;
  });
}
