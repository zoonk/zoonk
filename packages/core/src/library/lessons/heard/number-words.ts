/** From one to ten, as somebody counting out loud says them, with nothing named after. */
const NUMBER_WORDS: Readonly<Record<string, readonly string[]>> = {
  de: ["eins", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn"],
  en: ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"],
  es: ["uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez"],
  fr: ["un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix"],
  it: ["uno", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove", "dieci"],
  ja: ["いち", "に", "さん", "よん", "ご", "ろく", "なな", "はち", "きゅう", "じゅう"],
  ko: ["하나", "둘", "셋", "넷", "다섯", "여섯", "일곱", "여덟", "아홉", "열"],
  pl: [
    "jeden",
    "dwa",
    "trzy",
    "cztery",
    "pięć",
    "sześć",
    "siedem",
    "osiem",
    "dziewięć",
    "dziesięć",
  ],
  pt: ["um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez"],
  tr: ["bir", "iki", "üç", "dört", "beş", "altı", "yedi", "sekiz", "dokuz", "on"],
};

/** Empty in a language nobody wrote them in, whose things to count are only looked at. */
export function countOutLoud({ language, total }: { language: string; total: number }): string[] {
  const words = NUMBER_WORDS[language.split("-", 1)[0] ?? ""] ?? [];
  return total <= words.length ? words.slice(0, total) : [];
}
